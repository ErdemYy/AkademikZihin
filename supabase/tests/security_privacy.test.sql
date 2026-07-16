begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users(
  instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
  confirmation_token,email_change,email_change_token_new,recovery_token
) values
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000171','authenticated','authenticated','security-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000172','authenticated','authenticated','security-b@example.test','',now(),'{}','{}',now(),now(),'','','','');

select has_table('public','security_events','security event table');
select has_table('public','data_export_requests','data export request table');
select has_table('public','account_deletion_requests','account deletion request table');
select has_table('private','rate_limit_buckets','private distributed rate limit table');
select has_function('private','request_jwt_role','request role compatibility helper exists');
select is((select public from storage.buckets where id='user-exports'),false,'export bucket is private');
select is(
  (select count(*) from pg_policies where schemaname='storage' and tablename='objects'
   and policyname like '%user_exports%'),
  0::bigint,'browser has no direct export bucket policy'
);
select ok(
  (select with_check like '%name !~~ ''%..%''%' from pg_policies
   where schemaname='storage' and tablename='objects'
   and policyname='academic_documents_insert_own'),
  'document storage policy rejects traversal segments'
);
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.security_events'::regclass),'security events FORCE RLS');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.data_export_requests'::regclass),'exports FORCE RLS');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.account_deletion_requests'::regclass),'deletion requests FORCE RLS');
select ok(not has_table_privilege('authenticated','public.security_events','insert'),'browser cannot write security events');
select ok(not has_table_privilege('authenticated','private.rate_limit_buckets','select'),'browser cannot read rate limit keys');
select ok(not has_function_privilege('public','public.record_security_event(uuid,text,text,text,uuid,text,text,jsonb)','execute'),'PUBLIC cannot write events');
select ok(not has_function_privilege('anon','public.request_own_data_export(text)','execute'),'anonymous cannot request exports');
select ok(has_function_privilege('authenticated','public.request_own_data_export(text)','execute'),'authenticated user can request export');
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind='r' and not c.relrowsecurity),
  0::bigint,'every public table has RLS'
);
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','private') and p.prosrc like '%auth.role()%'),
  0::bigint,'live functions do not use auth.role()'
);
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind='v'
   and not coalesce((select option_value='true' from pg_options_to_table(c.reloptions)
                     where option_name='security_invoker'),false)),
  0::bigint,'all public views are security invoker'
);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000171',true);
select set_config('request.jwt.claim.role','authenticated',true);
select lives_ok($$select public.request_own_data_export('json')$$,'export request succeeds');
select lives_ok($$select public.request_own_data_export('json')$$,'duplicate export is idempotent');
select is((select count(*) from public.data_export_requests),1::bigint,'user sees one own export');
select lives_ok($$select public.request_own_account_deletion()$$,'deletion request succeeds');
select lives_ok($$select public.request_own_account_deletion()$$,'duplicate deletion request is idempotent');
select is((select count(*) from public.account_deletion_requests),1::bigint,'user sees one own deletion request');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000172',true);
select set_config('request.jwt.claim.role','authenticated',true);
select is((select count(*) from public.data_export_requests),0::bigint,'cross-user export access blocked');
select is((select count(*) from public.account_deletion_requests),0::bigint,'cross-user deletion access blocked');
select is((select count(*) from public.security_events),0::bigint,'cross-user security event access blocked');
reset role;

insert into private.rate_limit_buckets(key_hash,scope,window_started_at,request_count,expires_at)
values(repeat('d',64),'expired',now()-interval '2 hours',1,now()-interval '1 hour');

set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select ok(((public.consume_rate_limit(repeat('a',64),'rag.ask',2,60))->>'allowed')::boolean,'first request allowed');
select ok(((public.consume_rate_limit(repeat('a',64),'rag.ask',2,60))->>'allowed')::boolean,'second request allowed');
select ok(not ((public.consume_rate_limit(repeat('a',64),'rag.ask',2,60))->>'allowed')::boolean,'limit exceeded');
select lives_ok($$
  select public.record_security_event(
    '00000000-0000-0000-0000-000000000171','rate_limit_exceeded','warning',
    'test',gen_random_uuid(),repeat('b',64),repeat('c',64),'{"scope":"rag.ask"}'
  )
$$,'sanitized security event recorded');
select throws_ok($$
  select public.record_security_event(
    null,'webhook_auth_failed','high','test',null,null,null,
    '{"access_token":"must-not-be-stored"}'
  )
$$,'SECURITY_EVENT_SECRET_REJECTED','secret-like metadata rejected');
select is(
  (public.claim_data_export_request(
    (select id from public.data_export_requests where user_id='00000000-0000-0000-0000-000000000171'),
    '00000000-0000-0000-0000-000000000172'
  ))::text,
  null::text,'export claim requires matching verified user'
);
select lives_ok($$
  select public.claim_data_export_request(
    (select id from public.data_export_requests where user_id='00000000-0000-0000-0000-000000000171'),
    '00000000-0000-0000-0000-000000000171'
  )
$$,'matching export claim succeeds');
select throws_ok($$
  select public.complete_data_export_request(
    (select id from public.data_export_requests where user_id='00000000-0000-0000-0000-000000000171'),
    '00000000-0000-0000-0000-000000000171','../escape.json','{}'
  )
$$,'23514',null,'export path traversal rejected');
select lives_ok($$
  select public.complete_data_export_request(
    (select id from public.data_export_requests where user_id='00000000-0000-0000-0000-000000000171'),
    '00000000-0000-0000-0000-000000000171',
    'exports/00000000-0000-0000-0000-000000000171/export.json',
    '{"tables":["profiles"]}'
  )
$$,'matching export completed');
select is(
  ((public.cleanup_expired_private_data(100,true))->>'rateLimitBuckets')::integer,
  1,'retention dry-run reports without deletion'
);
reset role;
select is((select count(*) from private.rate_limit_buckets where scope='expired'),1::bigint,'dry-run preserves data');
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select is(
  ((public.cleanup_expired_private_data(100,false))->>'rateLimitBuckets')::integer,
  1,'retention cleanup deletes one batch'
);
reset role;
select is((select count(*) from private.rate_limit_buckets where scope='expired'),0::bigint,'expired bucket deleted');
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select is(
  ((public.cleanup_expired_private_data(100,false))->>'rateLimitBuckets')::integer,
  0,'retention cleanup is idempotent'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000171',true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub','00000000-0000-0000-0000-000000000171',
    'role','authenticated',
    'iat',extract(epoch from now())::bigint
  )::text,
  true
);
select lives_ok($$
  select public.confirm_own_account_deletion(
    (select id from public.account_deletion_requests
     where user_id='00000000-0000-0000-0000-000000000171')
  )
$$,'recently reauthenticated user confirms deletion');
select is(
  (select status from public.account_deletion_requests
   where user_id='00000000-0000-0000-0000-000000000171'),
  'confirmed','deletion moves to confirmed state'
);
reset role;

select * from finish();
rollback;
