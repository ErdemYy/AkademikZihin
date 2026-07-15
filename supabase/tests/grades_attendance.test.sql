begin;
create extension if not exists pgtap with schema extensions;
select plan(18);
insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token)
values('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000111','authenticated','authenticated','grades@example.test','',now(),'{}','{}',now(),now(),'','','','');
insert into public.courses(id,user_id,name,difficulty_level,credit) values('11000000-0000-0000-0000-000000000111','00000000-0000-0000-0000-000000000111','İstatistik',3,4);
select has_table('public','grade_components','grade components');
select has_table('public','grading_schemes','grading schemes');
select has_table('public','attendance_records','attendance records');
select has_table('public','attendance_summaries','attendance summaries');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.grade_components'::regclass),'grade RLS');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.attendance_records'::regclass),'attendance RLS');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000111',true);
insert into public.grading_schemes(user_id,course_id,target_score) values(auth.uid(),'11000000-0000-0000-0000-000000000111',80);
insert into public.grade_components(user_id,course_id,name,category,weight,max_score,earned_score) values
(auth.uid(),'11000000-0000-0000-0000-000000000111','Vize','midterm',40,100,75),
(auth.uid(),'11000000-0000-0000-0000-000000000111','Final','final',60,100,null);
select is((public.course_grade_snapshot('11000000-0000-0000-0000-000000000111')->>'currentAverage')::numeric,75.00,'weighted average');
select is((public.course_grade_snapshot('11000000-0000-0000-0000-000000000111')->>'neededOnRemaining')::numeric,83.33,'needed final');
select is((public.course_grade_snapshot('11000000-0000-0000-0000-000000000111')->>'maximumPossible')::numeric,90.00,'maximum possible');
select is((public.course_grade_snapshot('11000000-0000-0000-0000-000000000111')->>'missingComponents')::int,1,'missing component');
select is((public.gpa_snapshot()->>'creditGpa')::numeric,2.50,'credit-weighted GPA');
insert into public.attendance_records(user_id,course_id,attendance_date,status) values
(auth.uid(),'11000000-0000-0000-0000-000000000111','2026-07-01','present'),
(auth.uid(),'11000000-0000-0000-0000-000000000111','2026-07-02','late'),
(auth.uid(),'11000000-0000-0000-0000-000000000111','2026-07-03','absent');
reset role;
select is((select total_sessions from public.attendance_summaries),3,'summary sessions');
select is((select attendance_percent from public.attendance_summaries),50.00,'late counts half');
select is((select risk_status from public.attendance_summaries),'limit_exceeded','risk class');
select throws_ok($$insert into public.grade_components(user_id,course_id,name,weight,max_score,earned_score) values('00000000-0000-0000-0000-000000000111','11000000-0000-0000-0000-000000000111','Invalid',10,100,101)$$,'23514',null,'score validation');
select throws_ok($$insert into public.attendance_records(user_id,course_id,attendance_date,status) values('00000000-0000-0000-0000-000000000111','11000000-0000-0000-0000-000000000111','2026-07-03','present')$$,'23505',null,'one record per date');
select is((select count(*) from public.grade_components),2::bigint,'components persisted');
select is((select count(*) from public.attendance_records),3::bigint,'attendance persisted');
select * from finish(); rollback;
