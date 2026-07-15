begin;

create extension if not exists pgtap with schema extensions;
select plan(60);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000061','authenticated','authenticated','calendar-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
  ('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000062','authenticated','authenticated','calendar-b@example.test','',now(),'{}','{}',now(),now(),'','','','');

insert into public.courses (id, user_id, name)
values ('10000000-0000-0000-0000-000000000061','00000000-0000-0000-0000-000000000061','Takvim Test Dersi');

select has_table('public', 'calendar_connections', 'calendar_connections exists');
select has_table('public', 'calendar_oauth_states', 'calendar_oauth_states exists');
select has_table('public', 'calendar_events', 'calendar_events exists');
select has_table('public', 'calendar_sync_jobs', 'calendar_sync_jobs exists');
select has_table('private', 'calendar_connection_secrets', 'private token vault exists');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.calendar_connections'::regclass), 'connection RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.calendar_oauth_states'::regclass), 'oauth state RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.calendar_events'::regclass), 'event RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.calendar_sync_jobs'::regclass), 'job RLS forced');
select ok(not has_table_privilege('anon','public.calendar_connections','select'), 'anon cannot read connections');
select ok(has_table_privilege('authenticated','public.calendar_connections','select'), 'authenticated may read own metadata');
select ok(not has_table_privilege('authenticated','public.calendar_oauth_states','select'), 'browser cannot read oauth states');
select ok(not has_table_privilege('authenticated','public.calendar_sync_jobs','update'), 'browser cannot update jobs');
select ok(not has_table_privilege('authenticated','private.calendar_connection_secrets','select'), 'browser cannot read token vault');
select ok(has_function_privilege('service_role','public.consume_calendar_oauth_state(text,uuid)','execute'), 'service role consumes state');
select ok(not has_function_privilege('authenticated','public.consume_calendar_oauth_state(text,uuid)','execute'), 'browser cannot consume state directly');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
select set_config('request.jwt.claim.role','authenticated',true);
select lives_ok($$select public.issue_calendar_oauth_state(
  encode(extensions.digest('opaque-state-fixture','sha256'),'hex'),
  '{"version":1,"algorithm":"A256GCM","iv":"AAAAAAAAAAAAAAAA","ciphertext":"AAAA","tag":"AAAAAAAAAAAAAAAAAAAAAA"}'::jsonb,
  '/settings/integrations', now()+interval '9 minutes'
)$$, 'owner issues expiring hashed state');
reset role;
select is((select count(*) from public.calendar_oauth_states where state_hash='opaque-state-fixture'),0::bigint,'raw state is never stored');

set local role service_role;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claim.role','service_role',true);
select lives_ok($$select public.consume_calendar_oauth_state(
  encode(extensions.digest('opaque-state-fixture','sha256'),'hex'),
  '00000000-0000-0000-0000-000000000061'
)$$,'valid state consumed once');
reset role;
select is((select status from public.calendar_oauth_states limit 1),'consumed','state becomes consumed');
set local role service_role;
select throws_ok($$select public.consume_calendar_oauth_state(
  encode(extensions.digest('opaque-state-fixture','sha256'),'hex'),
  '00000000-0000-0000-0000-000000000061'
)$$,'OAUTH_STATE_REUSED','state replay rejected');
reset role;

insert into public.calendar_oauth_states(user_id,state_hash,code_verifier_encrypted,status,created_at,expires_at)
values ('00000000-0000-0000-0000-000000000061',repeat('b',64),'{}','issued',now()-interval '20 minutes',now()-interval '11 minutes');
set local role service_role;
select throws_ok($$select public.consume_calendar_oauth_state(
  repeat('b',64),'00000000-0000-0000-0000-000000000061'
)$$,'OAUTH_STATE_EXPIRED','expired state rejected');

select ok(public.prepare_google_calendar_connection('00000000-0000-0000-0000-000000000061') is not null,'connection prepared');
select is(
  public.prepare_google_calendar_connection('00000000-0000-0000-0000-000000000061'),
  (select id from public.calendar_connections where user_id='00000000-0000-0000-0000-000000000061'),
  'prepare is idempotent'
);
select lives_ok($$select public.save_google_calendar_secret(
  (select id from public.calendar_connections where user_id='00000000-0000-0000-0000-000000000061'),
  '00000000-0000-0000-0000-000000000061','{"ciphertext":"access"}','{"ciphertext":"refresh"}',now()+interval '1 hour',1
)$$,'encrypted token envelopes saved in private vault');
reset role;
select is((select count(*) from private.calendar_connection_secrets),1::bigint,'one private secret row exists');
set local role service_role;
select ok(public.activate_google_calendar_connection(
  (select id from public.calendar_connections where user_id='00000000-0000-0000-0000-000000000061'),
  '00000000-0000-0000-0000-000000000061','fixture-calendar-id','AkademikZihin','Europe/Istanbul',
  array['https://www.googleapis.com/auth/calendar.app.created']
),'connection activates only after vault write');
reset role;
select is((select status from public.calendar_connections),'active','connection active');
select throws_ok($$insert into public.calendar_connections(user_id,status)
values ('00000000-0000-0000-0000-000000000061','pending')$$,'23505',null,'one live Google connection per user');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
select set_config('request.jwt.claim.role','authenticated',true);
select is((select count(*) from public.calendar_connections),1::bigint,'owner sees connection metadata');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000062',true);
select is((select count(*) from public.calendar_connections),0::bigint,'other user cannot see connection');
reset role;

select lives_ok($$insert into public.assignments(
  id,user_id,course_id,title,due_at,priority
) values (
  '20000000-0000-0000-0000-000000000061','00000000-0000-0000-0000-000000000061',
  '10000000-0000-0000-0000-000000000061','Takvim ödevi',now()+interval '2 days','high'
)$$,'entity insert and outbox are one transaction');
select is((select count(*) from public.calendar_sync_jobs),1::bigint,'insert creates one outbox job');
select is((select status from public.calendar_sync_jobs),'pending','new job pending');
select lives_ok($$update public.assignments set title='Takvim ödevi güncel'
where id='20000000-0000-0000-0000-000000000061'$$,'entity update enqueues replacement');
select is((select count(*) from public.calendar_sync_jobs where status='cancelled'),1::bigint,'older pending job superseded');
select is((select count(*) from public.calendar_sync_jobs where status='pending'),1::bigint,'only one actionable pending job');

set local role service_role;
select lives_ok($$select public.claim_calendar_sync_job(
  (select id from public.calendar_sync_jobs where status='pending'),'worker-a',300
)$$,'job claim is atomic');
reset role;
select is((select status from public.calendar_sync_jobs where status='processing'),'processing','claimed job processing');
select is((select attempt_count from public.calendar_sync_jobs where status='processing'),1,'claim increments attempt');
set local role service_role;
select throws_ok($$select public.claim_calendar_sync_job(
  (select id from public.calendar_sync_jobs where status='processing'),'worker-b',300
)$$,'CALENDAR_JOB_NOT_CLAIMABLE','second worker cannot claim active lock');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
select set_config('request.jwt.claim.role','authenticated',true);
select throws_ok($$select public.claim_calendar_sync_jobs('browser-worker',10,300)$$,'42501',null,'browser cannot claim jobs');
reset role;

set local role service_role;
select ok(public.fail_calendar_sync_job(
  (select id from public.calendar_sync_jobs where status='processing'),'worker-a','retry_wait',
  'GOOGLE_QUOTA_EXCEEDED','Güvenli hata',now()
),'retryable job released');
reset role;
select is((select status from public.calendar_sync_jobs where status='retry_wait'),'retry_wait','job waits for retry');
set local role service_role;
select lives_ok($$select public.claim_calendar_sync_job(
  (select id from public.calendar_sync_jobs where status='retry_wait'),'worker-b',300
)$$,'available retry can be reclaimed');
select ok(public.complete_calendar_sync_job(
  (select id from public.calendar_sync_jobs where status='processing'),'worker-b','fixture-calendar-id',
  'abcdef12345','ical-fixture','"etag-1"','https://calendar.google.com/calendar/event?eid=fixture',
  repeat('c',64),now(),false
),'successful provider result completes atomically');
reset role;
select is((select sync_status from public.calendar_events),'synced','event mapping synced');
select throws_ok($$insert into public.calendar_events(
  user_id,calendar_connection_id,entity_type,entity_id,provider_calendar_id,provider_event_id,event_hash
) select user_id,calendar_connection_id,entity_type,entity_id,provider_calendar_id,'different12345',event_hash
from public.calendar_events limit 1$$,'23505',null,'entity mapping cannot duplicate');
select throws_ok($$insert into public.calendar_events(
  user_id,calendar_connection_id,entity_type,entity_id,provider_calendar_id,provider_event_id,event_hash
) select '00000000-0000-0000-0000-000000000062',calendar_connection_id,entity_type,entity_id,
  provider_calendar_id,'ownerbad123',event_hash from public.calendar_events limit 1$$,'23503',null,'mapping cannot cross connection owner');

select lives_ok($$delete from public.assignments where id='20000000-0000-0000-0000-000000000061'$$,'entity delete writes tombstone job');
select is((select count(*) from public.calendar_sync_jobs where operation='delete' and status='pending'),1::bigint,'delete job has priority after entity removal');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
select set_config('request.jwt.claim.role','authenticated',true);
select lives_ok($$select public.revoke_google_calendar_connection(
  (select id from public.calendar_connections where user_id='00000000-0000-0000-0000-000000000061')
)$$,'owner revokes connection idempotently');
reset role;
select is((select status from public.calendar_connections),'revoked','connection revoked');
select is((select count(*) from private.calendar_connection_secrets),0::bigint,'refresh token irreversibly removed');
select is((select count(*) from public.calendar_sync_jobs where status='pending'),0::bigint,'pending jobs cancelled on revoke');
select is((select count(*) from public.workflow_logs where workflow_name='CALENDAR_CONNECTION_REVOKE'),1::bigint,'revoke audit logged');

set local role anon;
select throws_ok($$select * from public.calendar_events$$,'42501',null,'anon cannot read mappings');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
select set_config('request.jwt.claim.role','authenticated',true);
select throws_ok($$update public.calendar_sync_jobs set status='succeeded'$$,'42501',null,'browser cannot forge job completion');
reset role;
select is((select count(*) from public.calendar_events where provider_event_id='abcdef12345'),1::bigint,'provider mapping remains unique and retained after revoke');
select ok((select revoked_at is not null from public.calendar_connections),'revoke timestamp recorded');

select * from finish();
rollback;
