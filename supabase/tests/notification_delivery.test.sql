begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (
  instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
  confirmation_token,email_change,email_change_token_new,recovery_token
) values
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000081','authenticated','authenticated','notify-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000082','authenticated','authenticated','notify-b@example.test','',now(),'{}','{}',now(),now(),'','','','');

select has_table('public','notifications','notifications table exists');
select has_table('public','notification_deliveries','delivery table exists');
select has_table('public','push_devices','device metadata table exists');
select has_table('private','push_device_secrets','encrypted token vault exists');
select has_table('public','notification_templates','template table exists');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.notifications'::regclass),'notification RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.notification_deliveries'::regclass),'delivery RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.push_devices'::regclass),'device RLS forced');
select ok(not has_table_privilege('authenticated','private.push_device_secrets','select'),'browser cannot read push token');
select ok(not has_table_privilege('authenticated','public.notifications','update'),'browser cannot mark notification sent');
select ok(has_function_privilege('service_role','public.claim_due_notifications(text,integer,integer)','execute'),'dispatcher may claim');
select ok(not has_function_privilege('authenticated','public.claim_due_notifications(text,integer,integer)','execute'),'browser cannot claim');
select ok(not has_function_privilege('authenticated','public.get_push_device_secret(uuid)','execute'),'browser cannot decrypt push token');
select is((select count(*) from public.notification_templates),26::bigint,'thirteen Turkish templates exist for email and push');

insert into public.notifications (
  id,user_id,notification_type,title,body,idempotency_key,scheduled_at,available_at
) values (
  '10000000-0000-0000-0000-000000000081','00000000-0000-0000-0000-000000000081',
  'test','Test','Güvenli test bildirimi','notify:test:081',now(),now()
);
select throws_ok($$insert into public.notifications (
  user_id,notification_type,title,body,idempotency_key
) values (
  '00000000-0000-0000-0000-000000000081','test','Duplicate','Duplicate','notify:test:081'
)$$,'23505',null,'notification idempotency rejects duplicate');

set local role service_role;
select is((select count(*) from public.claim_due_notifications('worker-7',10,300)),1::bigint,'due notification claimed');
select is((select count(*) from public.claim_due_notifications('worker-other',10,300)),0::bigint,'parallel claim is skipped');
select ok(public.complete_notification_dispatch(
  '10000000-0000-0000-0000-000000000081','worker-7','partially_sent',null,null
),'dispatcher completes atomically');

select lives_ok($$select public.upsert_push_device_secret(
  '00000000-0000-0000-0000-000000000081','mock','Pixel fixture','1.0',repeat('a',64),
  repeat('b',12),'{"version":1,"algorithm":"A256GCM","iv":"AAAA","ciphertext":"AAAA","tag":"AAAA"}',1
)$$,'encrypted push device inserted');
select lives_ok($$select public.upsert_push_device_secret(
  '00000000-0000-0000-0000-000000000081','mock','Pixel fixture','1.1',repeat('a',64),
  repeat('b',12),'{"version":1,"algorithm":"A256GCM","iv":"BBBB","ciphertext":"BBBB","tag":"BBBB"}',1
)$$,'same push token upserts idempotently');
reset role;
select is((select count(*) from public.push_devices),1::bigint,'duplicate active device does not exist');
select is((select count(*) from private.push_device_secrets),1::bigint,'raw token has one encrypted vault row');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000081',true);
select set_config('request.jwt.claim.role','authenticated',true);
select is((select count(*) from public.notifications),1::bigint,'owner sees notification');
select is((select count(*) from public.push_devices),1::bigint,'owner sees device metadata');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000082',true);
select is((select count(*) from public.notifications),0::bigint,'other user cannot read notification');
select is((select count(*) from public.push_devices),0::bigint,'other user cannot read device metadata');
reset role;

select * from finish();
rollback;
