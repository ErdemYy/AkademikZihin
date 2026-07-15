begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (
  instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
  confirmation_token,email_change,email_change_token_new,recovery_token
) values
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000091','authenticated','authenticated','plan-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000092','authenticated','authenticated','plan-b@example.test','',now(),'{}','{}',now(),now(),'','','','');

select has_table('public','study_preferences','study preferences exists');
select has_table('public','study_plans','study plans exists');
select has_table('public','study_tasks','study tasks exists');
select has_table('public','study_plan_generation_requests','generation requests exists');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.study_preferences'::regclass),'preferences RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.study_plans'::regclass),'plans RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.study_tasks'::regclass),'tasks RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.study_plan_generation_requests'::regclass),'requests RLS forced');
select is((select count(*) from public.study_preferences where user_id in (
  '00000000-0000-0000-0000-000000000091','00000000-0000-0000-0000-000000000092'
)),2::bigint,'auth trigger creates study preferences');

insert into public.courses (id,user_id,name,difficulty_level) values
('11000000-0000-0000-0000-000000000091','00000000-0000-0000-0000-000000000091','Planlama A',4),
('11000000-0000-0000-0000-000000000092','00000000-0000-0000-0000-000000000092','Planlama B',3);
insert into public.assignments (id,user_id,course_id,title,due_at,estimated_minutes) values
('12000000-0000-0000-0000-000000000091','00000000-0000-0000-0000-000000000091','11000000-0000-0000-0000-000000000091','Büyük ödev',now()+interval '5 days',120),
('12000000-0000-0000-0000-000000000092','00000000-0000-0000-0000-000000000092','11000000-0000-0000-0000-000000000092','Başka ödev',now()+interval '5 days',60);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000091',true);
select set_config('request.jwt.claim.role','authenticated',true);
select lives_ok(format($sql$select public.request_study_plan_generation(%L,%L,'weekly:91')$sql$,
  current_date+1,current_date+7),'generation request accepted');
select lives_ok(format($sql$select public.request_study_plan_generation(%L,%L,'weekly:91')$sql$,
  current_date+1,current_date+7),'duplicate request returns idempotently');
reset role;
select is((select count(*) from public.study_plan_generation_requests where user_id='00000000-0000-0000-0000-000000000091'),1::bigint,'duplicate generation request not inserted');

set local role service_role;
select ok((select public.claim_study_plan_generation(
  (select id from public.study_plan_generation_requests where user_id='00000000-0000-0000-0000-000000000091'),
  'planning-worker'
)).id is not null,'generation request claimed');
select ok(public.persist_study_plan_draft(
  (select id from public.study_plan_generation_requests where user_id='00000000-0000-0000-0000-000000000091'),
  'planning-worker','deterministic','Fixture plan',repeat('a',64),
  jsonb_build_array(
    jsonb_build_object(
      'assignmentId','12000000-0000-0000-0000-000000000091','courseId','11000000-0000-0000-0000-000000000091',
      'blockIndex',0,'title','Büyük ödev 1','scheduledStart',(now()+interval '1 day')::text,
      'scheduledEnd',(now()+interval '1 day 45 minutes')::text,'priorityScore',82.5
    ),
    jsonb_build_object(
      'assignmentId','12000000-0000-0000-0000-000000000091','courseId','11000000-0000-0000-0000-000000000091',
      'blockIndex',1,'title','Büyük ödev 2','scheduledStart',(now()+interval '1 day 1 hour')::text,
      'scheduledEnd',(now()+interval '1 day 1 hour 45 minutes')::text,'priorityScore',82.5
    )
  )
) is not null,'validated draft persisted atomically');
reset role;
select is((select count(*) from public.study_tasks),2::bigint,'large assignment split into two blocks');
select is((select status from public.study_plans limit 1),'awaiting_approval','generated plan awaits approval');
select is((select count(*) from public.calendar_sync_jobs where entity_type='study_task'),0::bigint,'unapproved plan has no calendar outbox');

insert into public.calendar_connections (
  id,user_id,status,calendar_id,calendar_name,calendar_timezone,granted_scopes,connected_at
) values (
  '13000000-0000-0000-0000-000000000091','00000000-0000-0000-0000-000000000091','active',
  'calendar-fixture','AkademikZihin','Europe/Istanbul',
  array['https://www.googleapis.com/auth/calendar.app.created'],now()
);
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000091',true);
select ok(public.approve_own_study_plan((select id from public.study_plans limit 1)),'owner approves plan');
reset role;
select is((select status from public.study_plans limit 1),'active','approved plan becomes active');
select is((select count(*) from public.calendar_sync_jobs where entity_type='study_task'),2::bigint,'approval enqueues study tasks');

select throws_ok($$insert into public.study_tasks (
  user_id,study_plan_id,course_id,assignment_id,source_block_index,title,
  scheduled_start,scheduled_end,estimated_minutes,priority_score
) values (
  '00000000-0000-0000-0000-000000000091',(select id from public.study_plans limit 1),
  '11000000-0000-0000-0000-000000000092','12000000-0000-0000-0000-000000000092',9,
  'Cross owner',now()+interval '2 days',now()+interval '2 days 1 hour',60,50
)$$,'23503',null,'composite ownership rejects another user source');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000091',true);
select is((select count(*) from public.study_plans),1::bigint,'owner sees plan');
select is((select count(*) from public.study_tasks),2::bigint,'owner sees tasks');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000092',true);
select is((select count(*) from public.study_plans),0::bigint,'other user cannot see plan');
select is((select count(*) from public.study_tasks),0::bigint,'other user cannot see tasks');
select throws_ok(format($sql$select public.request_study_plan_generation(%L,%L,'past')$sql$,
  current_date-2,current_date+1),'P0001','INVALID_STUDY_PLAN_PERIOD','past period rejected');
reset role;

select * from finish();
rollback;
