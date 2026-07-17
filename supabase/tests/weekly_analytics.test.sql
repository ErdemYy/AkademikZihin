begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token)
values
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000151','authenticated','authenticated','analytics-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000152','authenticated','authenticated','analytics-b@example.test','',now(),'{}','{}',now(),now(),'','','','');
update public.profiles set timezone='Europe/Istanbul',week_starts_on=1 where id='00000000-0000-0000-0000-000000000151';
update public.profiles set timezone='Europe/Istanbul',week_starts_on=0 where id='00000000-0000-0000-0000-000000000152';

insert into public.courses(id,user_id,name,code)
values('15000000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','Veri Yapıları','BLG202');
insert into public.assignments(id,user_id,course_id,title,due_at,status,completed_at)
values
('15100000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','Tamamlanan','2026-07-14 09:00+03','completed','2026-07-14 08:00+03'),
('15100000-0000-0000-0000-000000000152','00000000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','Geciken','2026-07-15 09:00+03','overdue',null),
('15100000-0000-0000-0000-000000000153','00000000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','İptal','2026-07-16 09:00+03','cancelled',null);

insert into public.study_plan_generation_requests(id,user_id,period_start,period_end,status,idempotency_key)
values('15200000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','2026-07-13','2026-07-19','completed','analytics-plan-request');
insert into public.study_plans(id,user_id,generation_request_id,period_start,period_end,status,approved_at)
values('15300000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','15200000-0000-0000-0000-000000000151','2026-07-13','2026-07-19','active','2026-07-12 10:00+03');
insert into public.study_tasks(id,user_id,study_plan_id,course_id,assignment_id,title,scheduled_start,scheduled_end,estimated_minutes,priority_score,status,completed_at)
values('15400000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','15300000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','15100000-0000-0000-0000-000000000151','Haftalık çalışma','2026-07-13 21:30+00','2026-07-13 22:30+00',60,80,'completed','2026-07-13 22:25+00');

insert into public.study_sessions(id,user_id,course_id,status,focus_minutes,planned_cycles,completed_cycles,total_focus_seconds,interruption_count,focus_rating,started_at,ended_at,last_transition_at,idempotency_key)
values
('15500000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','completed',45,2,2,5400,2,4,'2026-07-13 20:00+00','2026-07-13 21:30+00','2026-07-13 21:30+00','analytics-current'),
('15500000-0000-0000-0000-000000000152','00000000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','cancelled',60,2,0,7200,5,1,'2026-07-14 10:00+00','2026-07-14 11:00+00','2026-07-14 11:00+00','analytics-cancelled'),
('15500000-0000-0000-0000-000000000153','00000000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','completed',90,2,2,10800,0,5,'2026-07-06 08:00+00','2026-07-06 11:00+00','2026-07-06 11:00+00','analytics-previous');

insert into public.documents(id,user_id,course_id,title,original_filename,storage_path,mime_type,file_extension,byte_size,sha256,status,page_count)
values('15600000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','Quiz Kaynağı','quiz.txt','analytics/quiz.txt','text/plain','txt',100,repeat('a',64),'ready',1);
insert into public.quizzes(id,document_id,user_id,title,question_count)
values('15700000-0000-0000-0000-000000000151','15600000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','Haftalık Quiz',10);
insert into public.attempts(id,quiz_id,user_id,status,score,correct_count,started_at,submitted_at,idempotency_key)
values
('15800000-0000-0000-0000-000000000151','15700000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','submitted',80,8,'2026-07-15 10:00+03','2026-07-15 10:10+03','analytics-quiz-submitted'),
('15800000-0000-0000-0000-000000000152','15700000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','in_progress',null,null,'2026-07-15 11:00+03',null,'analytics-quiz-open');
insert into public.flashcards(id,document_id,user_id,front,back,source_pages)
values('15900000-0000-0000-0000-000000000151','15600000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','Soru','Yanıt',array[1]);
insert into public.flashcard_reviews(flashcard_id,user_id,quality,previous_interval,new_interval,previous_ease,new_ease,idempotency_key,reviewed_at)
values
('15900000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151',4,1,6,2.5,2.6,'analytics-review-1','2026-07-16 09:00+03'),
('15900000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151',2,6,1,2.6,2.3,'analytics-review-2','2026-07-16 09:10+03');
insert into public.attendance_records(user_id,course_id,attendance_date,status)
values('00000000-0000-0000-0000-000000000151','15000000-0000-0000-0000-000000000151','2026-07-16','absent');
insert into public.academic_goals(id,user_id,goal_type,target_value,period_start,period_end)
values('15a00000-0000-0000-0000-000000000151','00000000-0000-0000-0000-000000000151','weekly_study_minutes',60,'2026-07-13','2026-07-19');

select has_table('public','academic_goals','academic goals table');
select has_table('public','weekly_reports','weekly reports table');
select has_table('public','weekly_report_metrics','queryable report metrics table');
select has_table('public','analytics_generation_jobs','analytics jobs table');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.academic_goals'::regclass),'goal FORCE RLS');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.weekly_reports'::regclass),'report FORCE RLS');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.weekly_report_metrics'::regclass),'metrics FORCE RLS');
select has_index('public','weekly_reports','weekly_reports_user_history_idx','report history index');
select is((select count(*) from public.notification_templates where template_key in ('weekly_report_ready','academic_regression','attendance_risk','goal_achieved')),8::bigint,'weekly report email and push templates');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000151',true);
select set_config('request.jwt.claim.role','authenticated',true);
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->>'periodStart'),'2026-07-13','Istanbul local week starts Monday');
select is((public.analytics_snapshot('last_4_weeks','2026-07-15 21:30+00')->>'periodStart'),'2026-06-22','last four weeks boundary');
select is((public.analytics_snapshot('this_term','2026-07-15 21:30+00')->>'periodStart'),'2026-07-01','term boundary');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'metrics'->'planned_study_minutes'->>'value')::numeric,60::numeric,'planned minutes');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'metrics'->'actual_study_minutes'->>'value')::numeric,90::numeric,'actual minutes exclude cancelled session');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'metrics'->'assignment_completion_rate'->>'value')::numeric,50::numeric,'cancelled assignment excluded');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'metrics'->'overdue_assignments'->>'value')::numeric,1::numeric,'overdue assignment count');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'metrics'->'quiz_accuracy'->>'value')::numeric,80::numeric,'only submitted quiz counted');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'metrics'->'flashcard_retention_rate'->>'value')::numeric,50::numeric,'flashcard retention');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'metrics'->'attendance_risk_count'->>'value')::numeric,1::numeric,'attendance risk');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'comparison'->'actual_study_minutes'->>'direction'),'decrease','equal prior period comparison');
select lives_ok($$select public.generate_weekly_report('2026-07-16')$$,'deterministic fallback report generated');
select lives_ok($$select public.generate_weekly_report('2026-07-16')$$,'weekly report idempotent');
select is((select count(*) from public.weekly_reports),1::bigint,'one report per user and week');
select is((select narrative_provider from public.weekly_reports),'deterministic','AI unavailable fallback used');
select is((select numeric_value from public.weekly_report_metrics where metric_key='goal_achievement_rate'),100::numeric,'goal achievement calculated');
select is((select status from public.academic_goals where id='15a00000-0000-0000-0000-000000000151'),'achieved','goal status updated');
select is((select count(*) from public.notifications where notification_type='weekly_report_ready'),1::bigint,'weekly ready notification idempotent');
select is((select count(*) from public.notifications where notification_type='academic_regression'),1::bigint,'regression notification created');
select is((select count(*) from public.notifications where notification_type='attendance_risk'),1::bigint,'attendance risk notification created');
select is((select count(*) from public.notifications where notification_type='goal_achieved'),1::bigint,'goal notification created');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000152',true);
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->>'periodStart'),'2026-07-12','Sunday week start respected');
select is((public.analytics_snapshot('this_week','2026-07-15 21:30+00')->'metrics'->'actual_study_minutes'->>'value')::numeric,0::numeric,'zero data is safe');
select is((select count(*) from public.weekly_reports),0::bigint,'RLS hides other report');
select lives_ok($$select public.request_weekly_report('2026-07-16')$$,'analytics job requested');
reset role;

set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select is((public.claim_analytics_job('00000000-0000-0000-0000-000000000151','worker')).id,null::uuid,'service user filter does not claim another user job');
select lives_ok($$select public.claim_analytics_job('00000000-0000-0000-0000-000000000152','worker')$$,'own analytics job claimed');
select throws_ok(format($$select public.complete_analytics_job(%L,'00000000-0000-0000-0000-000000000151',null,null,null)$$,(select id from public.analytics_generation_jobs where user_id='00000000-0000-0000-0000-000000000152')),'ANALYTICS_JOB_NOT_CLAIMED','service completion requires verified user filter');
select throws_ok(format($$select public.complete_analytics_job(%L,'00000000-0000-0000-0000-000000000152','Bu hafta 999 dakika çalışıldı.','mock','mock-narrative')$$,(select id from public.analytics_generation_jobs where user_id='00000000-0000-0000-0000-000000000152')),'NARRATIVE_NUMBERS_NOT_ALLOWED','AI narrative cannot alter numbers');
select lives_ok(format($$select public.complete_analytics_job(%L,'00000000-0000-0000-0000-000000000152','Çalışma ritmi istikrarlı görünüyor.','mock','mock-narrative')$$,(select id from public.analytics_generation_jobs where user_id='00000000-0000-0000-0000-000000000152')),'number-free AI narrative accepted');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000152',true);
select is((select count(*) from public.weekly_reports),1::bigint,'second user sees only own report');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000151',true);
select is((select count(*) from public.weekly_reports),1::bigint,'first user still isolated');
reset role;

select ok(not has_function_privilege('authenticated','public.complete_analytics_job(uuid,uuid,text,text,text)','execute'),'browser cannot complete analytics job');
select ok(not has_function_privilege('authenticated','public.analytics_snapshot_for_user(uuid,text,timestamptz)','execute'),'browser cannot request another user analytics snapshot');
select ok(not has_function_privilege('authenticated','public.claim_analytics_job(uuid,text)','execute'),'browser cannot claim analytics job');
select ok(not has_function_privilege('authenticated','public.fail_analytics_job(uuid,uuid,text)','execute'),'browser cannot fail analytics job');
select ok(not has_function_privilege('authenticated','public.recover_stale_study_sessions(interval)','execute'),'browser cannot run stale session recovery');
select lives_ok($$explain (costs off) select public.analytics_snapshot_for_user('00000000-0000-0000-0000-000000000151','this_week','2026-07-15 21:30+00')$$,'analytics query performance smoke');

select * from finish();
rollback;
