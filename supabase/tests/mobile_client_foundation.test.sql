begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (
  instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
  confirmation_token,email_change,email_change_token_new,recovery_token
) values
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000a1','authenticated','authenticated','mobile-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000a2','authenticated','authenticated','mobile-b@example.test','',now(),'{}','{}',now(),now(),'','','','');

select has_column('public','notifications','read_at','mobile notification read state exists');
select ok(has_function_privilege('authenticated','public.mark_own_notification_read(uuid)','execute'),'authenticated mobile client may mark own notification read');
select ok(not has_table_privilege('authenticated','public.notifications','update'),'mobile client cannot update arbitrary notification state');

insert into public.notifications (id,user_id,notification_type,title,body,idempotency_key) values
('20000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a1','test','Mobil A','A','mobile:a'),
('20000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a2','test','Mobil B','B','mobile:b');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',true);
select set_config('request.jwt.claim.role','authenticated',true);
select ok(public.mark_own_notification_read('20000000-0000-0000-0000-0000000000a1'),'owner marks notification read');
select ok(not public.mark_own_notification_read('20000000-0000-0000-0000-0000000000a2'),'cross-owner notification is unchanged');
reset role;

select ok((select read_at is not null from public.notifications where id='20000000-0000-0000-0000-0000000000a1'),'owner read timestamp persisted');
select ok((select read_at is null from public.notifications where id='20000000-0000-0000-0000-0000000000a2'),'other notification remains unread');

select * from finish();
rollback;
