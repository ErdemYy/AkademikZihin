begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000071','authenticated','authenticated','calendar-6b-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
  ('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000072','authenticated','authenticated','calendar-6b-b@example.test','',now(),'{}','{}',now(),now(),'','','','');

insert into public.calendar_connections (
  id,user_id,status,calendar_id,calendar_name,calendar_timezone,granted_scopes,connected_at
) values (
  '10000000-0000-0000-0000-000000000071','00000000-0000-0000-0000-000000000071','active',
  'calendar-6b-fixture','AkademikZihin','Europe/Istanbul',
  array['https://www.googleapis.com/auth/calendar.app.created'],now()
);

select has_table('public','calendar_sync_states','sync state table exists');
select has_table('private','calendar_sync_state_secrets','encrypted sync token vault exists');
select has_table('public','calendar_sync_conflicts','conflict table exists');
select has_table('public','calendar_watch_channels','watch channel table exists');
select has_table('public','calendar_busy_sources','busy source table exists');
select has_table('public','calendar_busy_blocks','privacy-safe busy block table exists');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.calendar_sync_states'::regclass),'sync state RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.calendar_sync_conflicts'::regclass),'conflict RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.calendar_watch_channels'::regclass),'watch RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.calendar_busy_blocks'::regclass),'busy block RLS forced');
select ok(not has_table_privilege('authenticated','private.calendar_sync_state_secrets','select'),'browser cannot read sync token');
select ok(not has_table_privilege('authenticated','public.calendar_sync_conflicts','update'),'browser cannot update conflicts directly');
select ok(not has_table_privilege('authenticated','public.calendar_watch_channels','update'),'browser cannot mutate watch channels');
select ok(has_function_privilege('service_role','public.claim_calendar_sync_state(uuid,text,boolean,integer)','execute'),'service worker may claim sync state');
select ok(not has_function_privilege('authenticated','public.claim_calendar_sync_state(uuid,text,boolean,integer)','execute'),'browser cannot claim sync state');
select ok(has_function_privilege('service_role','public.claim_calendar_sync_conflict(uuid,text,integer)','execute'),'service worker may claim conflict resolution');
select ok(not has_function_privilege('authenticated','public.claim_calendar_sync_conflict(uuid,text,integer)','execute'),'browser cannot bypass conflict server action');
select ok(not has_function_privilege('authenticated','public.complete_calendar_sync_conflict_resolution(uuid,text,text)','execute'),'browser cannot mark a conflict resolved directly');
select ok(not has_function_privilege('authenticated','public.resolve_calendar_sync_conflict(uuid,text)','execute'),'legacy resolution RPC is not browser callable');
select is((select count(*) from public.calendar_sync_states),1::bigint,'active connection creates one full-sync state');
select is((select status from public.calendar_sync_states),'full_sync_required','initial state requires full sync');

set local role service_role;
select lives_ok($$select public.claim_calendar_sync_state(
  '10000000-0000-0000-0000-000000000071','worker-6b',false,300
)$$,'sync lock claimed atomically');
select throws_ok($$select public.claim_calendar_sync_state(
  '10000000-0000-0000-0000-000000000071','other-worker',false,300
)$$,'CALENDAR_SYNC_NOT_CLAIMABLE','parallel worker rejected');
select ok(public.complete_calendar_inbound_sync(
  (select id from public.calendar_sync_states),'worker-6b',
  '{"version":1,"algorithm":"A256GCM","iv":"AAAAAAAAAAAAAAAA","ciphertext":"AAAA","tag":"AAAAAAAAAAAAAAAAAAAAAA"}',
  1,true,3
),'full sync completes with encrypted final-page token');
reset role;
select is((select status from public.calendar_sync_states),'idle','completed state is idle');
select ok((select sync_token_present from public.calendar_sync_states),'only token-presence metadata is public');
select is((select count(*) from private.calendar_sync_state_secrets),1::bigint,'encrypted token is stored privately');

set local role service_role;
select lives_ok($$select public.claim_calendar_sync_state(
  '10000000-0000-0000-0000-000000000071','worker-expired',false,300
)$$,'incremental worker claims state');
select ok(public.fail_calendar_inbound_sync(
  (select id from public.calendar_sync_states),'worker-expired','CALENDAR_SYNC_TOKEN_EXPIRED',true
),'410 marks full recovery required');
reset role;
select is((select count(*) from private.calendar_sync_state_secrets),0::bigint,'410 irreversibly clears stale sync token');
select ok((select full_sync_required from public.calendar_sync_states),'410 never deletes mappings and requests full sync');

insert into public.calendar_watch_channels (
  user_id,calendar_connection_id,channel_id,channel_token_hash,resource_id,
  provider_calendar_id,status,expires_at
) values (
  '00000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000071',
  'channel-00000000000000000000000000000001',repeat('a',64),'resource-fixture',
  'calendar-6b-fixture','active',now()+interval '1 day'
);
set local role service_role;
select is(
  (public.register_calendar_push_notification(
    'channel-00000000000000000000000000000001',repeat('a',64),'resource-fixture',1
  )->>'accepted')::boolean,
  true,
  'valid push only requests a sync'
);
select is(
  (public.register_calendar_push_notification(
    'channel-00000000000000000000000000000001',repeat('a',64),'resource-fixture',1
  )->>'duplicate')::boolean,
  true,
  'duplicate message number is idempotent'
);
select throws_ok($$select public.register_calendar_push_notification(
  'channel-00000000000000000000000000000001',repeat('b',64),'resource-fixture',2
)$$,'42501','CALENDAR_WATCH_AUTH_FAILED','wrong channel token hash rejected');
reset role;
select is((select last_message_number from public.calendar_watch_channels),1::bigint,'out-of-order or duplicate push does not advance state');

select is(
  (select count(*) from information_schema.columns where table_schema='public'
    and table_name='calendar_busy_blocks'
    and column_name in ('title','summary','description','attendees','location')),
  0::bigint,
  'busy cache cannot store event content'
);
select is(
  (select count(*) from information_schema.columns where table_schema='public'
    and table_name='calendar_watch_channels' and column_name='channel_token'),
  0::bigint,
  'raw watch channel token has no database column'
);

insert into public.calendar_sync_conflicts (
  id,user_id,calendar_connection_id,entity_type,entity_id,provider_event_id,
  conflict_type,status,reason_code,remote_hash
) values (
  '20000000-0000-0000-0000-000000000071','00000000-0000-0000-0000-000000000071',
  '10000000-0000-0000-0000-000000000071','assignment','30000000-0000-0000-0000-000000000071',
  'provider-event-fixture','remote_deleted','open','CALENDAR_REMOTE_DELETED',repeat('c',64)
);
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000071',true);
select set_config('request.jwt.claim.role','authenticated',true);
select is((select count(*) from public.calendar_sync_conflicts),1::bigint,'owner sees safe conflict metadata');
select ok(public.ignore_calendar_sync_conflict('20000000-0000-0000-0000-000000000071'),'owner may ignore through secure RPC');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000072',true);
select is((select count(*) from public.calendar_sync_conflicts),0::bigint,'other user cannot see conflict');
select ok(not public.ignore_calendar_sync_conflict('20000000-0000-0000-0000-000000000071'),'other user cannot mutate conflict');
reset role;
select is((select status from public.calendar_sync_conflicts),'ignored','ignore has explicit retained status');
select ok((select expires_at <= now()+interval '31 days' from public.calendar_sync_conflicts),'ignored conflict has 30-day retention');

select * from finish();
rollback;
