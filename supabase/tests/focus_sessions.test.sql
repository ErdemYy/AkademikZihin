begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token)
values('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000101','authenticated','authenticated','focus@example.test','',now(),'{}','{}',now(),now(),'','','','');

select has_table('public','study_sessions','sessions table');
select has_table('public','study_session_segments','segments table');
select has_table('public','study_session_events','events table');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.study_sessions'::regclass),'session RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.study_session_segments'::regclass),'segment RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.study_session_events'::regclass),'event RLS forced');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000101',true);
select lives_ok($$select public.start_study_session('pomodoro_25_5',25,5,15,2,null,null,'focus-1')$$,'starts session');
select lives_ok($$select public.start_study_session('pomodoro_25_5',25,5,15,2,null,null,'focus-1')$$,'start idempotent');
select throws_ok($$select public.start_study_session('free',30,0,0,1,null,null,'focus-2')$$,'ACTIVE_STUDY_SESSION_EXISTS','one active session');
select lives_ok(format($$select public.pause_study_session(%L,1,'pause-1')$$,(select id from public.study_sessions limit 1)),'pauses');
select lives_ok(format($$select public.resume_study_session(%L,2,'resume-1')$$,(select id from public.study_sessions limit 1)),'resumes');
select throws_ok(format($$select public.pause_study_session(%L,1,'stale')$$,(select id from public.study_sessions limit 1)),'STUDY_SESSION_VERSION_CONFLICT','stale version rejected');
select lives_ok(format($$select public.add_study_session_interruption(%L,3,'interrupt-1','telefon')$$,(select id from public.study_sessions limit 1)),'interruption captured');
reset role;
select is((select interruption_count from public.study_sessions limit 1),1,'interruption count');
select is((select count(*) from public.study_session_segments),1::bigint,'no per-second writes');
select is((select count(*) from public.study_session_events),4::bigint,'transition event log');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000101',true);
select lives_ok(format($$select public.complete_study_session(%L,4,5::smallint,'done-1')$$,(select id from public.study_sessions limit 1)),'completes');
reset role;
select is((select status from public.study_sessions limit 1),'completed','terminal status');
select * from finish();
rollback;
