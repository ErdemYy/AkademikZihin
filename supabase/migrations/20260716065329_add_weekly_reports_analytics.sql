-- FAZ 15: deterministic weekly academic reports, goals and analytics.

create table public.academic_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid,
  goal_type text not null,
  target_value numeric(12,2) not null,
  period_start date not null,
  period_end date not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_goals_id_user_unique unique(id,user_id),
  constraint academic_goals_course_owner_fk foreign key(course_id,user_id)
    references public.courses(id,user_id) on delete cascade,
  constraint academic_goals_type check(goal_type in (
    'weekly_study_minutes','assignment_completion_rate','quiz_accuracy',
    'course_study_minutes','attendance_limit'
  )),
  constraint academic_goals_target check(target_value >= 0 and target_value <= 100000),
  constraint academic_goals_period check(period_end >= period_start),
  constraint academic_goals_status check(status in ('active','achieved','paused','cancelled')),
  constraint academic_goals_course_required check(
    (goal_type='course_study_minutes' and course_id is not null)
    or goal_type<>'course_study_minutes'
  )
);

create table public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  week_end date not null,
  timezone text not null,
  week_starts_on smallint not null,
  status text not null default 'generating',
  generated_at timestamptz,
  narrative text,
  narrative_provider text,
  narrative_model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint weekly_reports_id_user_unique unique(id,user_id),
  constraint weekly_reports_user_week_unique unique(user_id,week_start),
  constraint weekly_reports_week check(week_end=week_start+6),
  constraint weekly_reports_week_start check(week_starts_on between 0 and 6),
  constraint weekly_reports_status check(status in ('generating','ready','failed')),
  constraint weekly_reports_timezone check(char_length(timezone) between 1 and 64),
  constraint weekly_reports_narrative check(narrative is null or char_length(narrative)<=4000),
  constraint weekly_reports_provider check(narrative_provider is null or char_length(narrative_provider)<=80),
  constraint weekly_reports_model check(narrative_model is null or char_length(narrative_model)<=120),
  constraint weekly_reports_ready check((status='ready' and generated_at is not null) or status<>'ready')
);

create table public.weekly_report_metrics (
  id uuid primary key default gen_random_uuid(),
  weekly_report_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  metric_key text not null,
  course_id uuid,
  academic_goal_id uuid,
  numeric_value numeric(14,2) not null,
  unit text not null,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint weekly_report_metrics_report_owner_fk foreign key(weekly_report_id,user_id)
    references public.weekly_reports(id,user_id) on delete cascade,
  constraint weekly_report_metrics_course_owner_fk foreign key(course_id,user_id)
    references public.courses(id,user_id) on delete cascade,
  constraint weekly_report_metrics_goal_owner_fk foreign key(academic_goal_id,user_id)
    references public.academic_goals(id,user_id) on delete cascade,
  constraint weekly_report_metrics_key check(metric_key ~ '^[a-z][a-z0-9_]{1,79}$'),
  constraint weekly_report_metrics_unit check(unit in ('minutes','count','percent','score','ratio')),
  constraint weekly_report_metrics_metadata check(jsonb_typeof(metadata_json)='object' and pg_column_size(metadata_json)<=8192),
  constraint weekly_report_metrics_unique unique nulls not distinct(
    weekly_report_id,metric_key,course_id,academic_goal_id
  )
);

create table public.analytics_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  week_end date not null,
  idempotency_key text not null,
  status text not null default 'pending',
  claimed_at timestamptz,
  claimed_by text,
  attempt_count integer not null default 0,
  last_error_code text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint analytics_jobs_user_key unique(user_id,idempotency_key),
  constraint analytics_jobs_week check(week_end=week_start+6),
  constraint analytics_jobs_status check(status in ('pending','processing','completed','failed')),
  constraint analytics_jobs_attempts check(attempt_count between 0 and 20),
  constraint analytics_jobs_lengths check(
    char_length(idempotency_key) between 1 and 200
    and (claimed_by is null or char_length(claimed_by)<=100)
    and (last_error_code is null or char_length(last_error_code)<=100)
  ),
  constraint analytics_jobs_claim check(
    (status='processing' and claimed_at is not null and claimed_by is not null)
    or status<>'processing'
  )
);

create index academic_goals_user_period_idx on public.academic_goals(user_id,period_start,period_end,status);
create index weekly_reports_user_history_idx on public.weekly_reports(user_id,week_start desc);
create index weekly_report_metrics_report_idx on public.weekly_report_metrics(weekly_report_id,metric_key);
create index weekly_report_metrics_user_course_idx on public.weekly_report_metrics(user_id,course_id,metric_key);
create index analytics_jobs_dispatch_idx on public.analytics_generation_jobs(created_at)
  where status in ('pending','failed');

create trigger academic_goals_updated before update on public.academic_goals
for each row execute function private.handle_updated_at();
create trigger weekly_reports_updated before update on public.weekly_reports
for each row execute function private.handle_updated_at();
create trigger analytics_jobs_updated before update on public.analytics_generation_jobs
for each row execute function private.handle_updated_at();

create or replace function private.analytics_week_bounds(p_user_id uuid,p_reference_date date)
returns table(
  week_start date,week_end date,timezone text,week_starts_on smallint,
  utc_start timestamptz,utc_end timestamptz
)
language plpgsql
security definer
set search_path=''
stable
as $$
declare v_timezone text;v_week_starts smallint;v_start date;
begin
  select p.timezone,p.week_starts_on into v_timezone,v_week_starts
  from public.profiles p where p.id=p_user_id;
  if v_timezone is null then raise exception 'PROFILE_NOT_FOUND';end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=v_timezone) then
    raise exception 'INVALID_TIMEZONE';
  end if;
  v_start:=p_reference_date-((extract(dow from p_reference_date)::integer-v_week_starts+7)%7);
  return query select v_start,v_start+6,v_timezone,v_week_starts,
    v_start::timestamp at time zone v_timezone,
    (v_start+7)::timestamp at time zone v_timezone;
end;$$;

create or replace function private.calculate_academic_metrics(
  p_user_id uuid,p_period_start date,p_period_end date,p_timezone text
)
returns table(metric_key text,course_id uuid,numeric_value numeric,unit text,metadata_json jsonb)
language plpgsql
security definer
set search_path=''
stable
as $$
declare v_start timestamptz;v_end timestamptz;
begin
  if p_period_end<p_period_start or p_period_end>p_period_start+366 then raise exception 'INVALID_PERIOD';end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'INVALID_TIMEZONE';end if;
  v_start:=p_period_start::timestamp at time zone p_timezone;
  v_end:=(p_period_end+1)::timestamp at time zone p_timezone;

  return query
  select 'planned_study_minutes',null::uuid,coalesce(sum(t.estimated_minutes),0)::numeric,'minutes','{}'::jsonb
  from public.study_tasks t where t.user_id=p_user_id and t.status<>'cancelled'
    and t.scheduled_start>=v_start and t.scheduled_start<v_end;
  return query
  select 'actual_study_minutes',null::uuid,round(coalesce(sum(s.total_focus_seconds),0)::numeric/60,2),'minutes','{}'::jsonb
  from public.study_sessions s where s.user_id=p_user_id and s.status='completed'
    and s.ended_at>=v_start and s.ended_at<v_end;
  return query
  select 'focus_session_count',null::uuid,count(*)::numeric,'count','{}'::jsonb
  from public.study_sessions s where s.user_id=p_user_id and s.status='completed'
    and s.ended_at>=v_start and s.ended_at<v_end;
  return query
  select 'average_focus_score',null::uuid,round(coalesce(avg(s.focus_rating),0)::numeric,2),'score','{}'::jsonb
  from public.study_sessions s where s.user_id=p_user_id and s.status='completed'
    and s.ended_at>=v_start and s.ended_at<v_end and s.focus_rating is not null;
  return query
  select 'interruption_count',null::uuid,coalesce(sum(s.interruption_count),0)::numeric,'count','{}'::jsonb
  from public.study_sessions s where s.user_id=p_user_id and s.status='completed'
    and s.ended_at>=v_start and s.ended_at<v_end;
  return query
  select 'completed_assignments',null::uuid,count(*)::numeric,'count','{}'::jsonb
  from public.assignments a where a.user_id=p_user_id and a.status='completed'
    and a.completed_at>=v_start and a.completed_at<v_end;
  return query
  select 'overdue_assignments',null::uuid,count(*)::numeric,'count','{}'::jsonb
  from public.assignments a where a.user_id=p_user_id and a.status not in ('completed','cancelled')
    and a.due_at>=v_start and a.due_at<v_end and a.due_at<least(v_end,clock_timestamp());
  return query
  select 'rescheduled_study_tasks',null::uuid,count(*)::numeric,'count','{}'::jsonb
  from public.study_tasks t where t.user_id=p_user_id and t.status<>'cancelled' and t.reschedule_count>0
    and t.scheduled_start>=v_start and t.scheduled_start<v_end;
  return query
  select 'assignment_completion_rate',null::uuid,
    case when count(*)=0 then 0 else round(count(*) filter(where a.completed_at is not null and a.completed_at<v_end)::numeric/count(*)*100,2) end,
    'percent',jsonb_build_object('eligible',count(*),'completed',count(*) filter(where a.completed_at is not null and a.completed_at<v_end))
  from public.assignments a where a.user_id=p_user_id and a.status<>'cancelled'
    and a.due_at>=v_start and a.due_at<v_end;
  return query
  select 'quiz_attempt_count',null::uuid,count(*)::numeric,'count','{}'::jsonb
  from public.attempts a where a.user_id=p_user_id and a.status='submitted'
    and a.submitted_at>=v_start and a.submitted_at<v_end;
  return query
  select 'quiz_accuracy',null::uuid,round(coalesce(avg(a.score),0)::numeric,2),'percent','{}'::jsonb
  from public.attempts a where a.user_id=p_user_id and a.status='submitted'
    and a.submitted_at>=v_start and a.submitted_at<v_end;
  return query
  select 'flashcards_reviewed',null::uuid,count(*)::numeric,'count','{}'::jsonb
  from public.flashcard_reviews r where r.user_id=p_user_id and r.reviewed_at>=v_start and r.reviewed_at<v_end;
  return query
  select 'flashcard_retention_rate',null::uuid,
    case when count(*)=0 then 0 else round(count(*) filter(where r.quality>=3)::numeric/count(*)*100,2) end,
    'percent',jsonb_build_object('reviews',count(*),'retained',count(*) filter(where r.quality>=3))
  from public.flashcard_reviews r where r.user_id=p_user_id and r.reviewed_at>=v_start and r.reviewed_at<v_end;
  return query
  select 'attendance_risk_count',null::uuid,count(*)::numeric,'count','{}'::jsonb
  from public.attendance_summaries a where a.user_id=p_user_id and a.risk_status in ('warning','critical','limit_exceeded');
  return query
  select 'attendance_absence_count',null::uuid,count(*)::numeric,'count','{}'::jsonb
  from public.attendance_records a where a.user_id=p_user_id and a.status='absent'
    and a.attendance_date between p_period_start and p_period_end;
  return query
  select 'study_plan_adherence',null::uuid,
    case when count(*)=0 then 0 else round(count(*) filter(where t.status='completed' and t.completed_at<v_end)::numeric/count(*)*100,2) end,
    'percent',jsonb_build_object('planned',count(*),'completed',count(*) filter(where t.status='completed' and t.completed_at<v_end))
  from public.study_tasks t where t.user_id=p_user_id and t.status<>'cancelled'
    and t.scheduled_start>=v_start and t.scheduled_start<v_end;
  return query
  select 'graded_component_average',null::uuid,
    round(coalesce(avg(g.earned_score/g.max_score*100) filter(where g.earned_score is not null),0)::numeric,2),
    'percent','{}'::jsonb
  from public.grade_components g where g.user_id=p_user_id and g.occurred_on between p_period_start and p_period_end;

  return query
  select 'course_study_minutes',s.course_id,round(sum(s.total_focus_seconds)::numeric/60,2),'minutes','{}'::jsonb
  from public.study_sessions s where s.user_id=p_user_id and s.status='completed' and s.course_id is not null
    and s.ended_at>=v_start and s.ended_at<v_end group by s.course_id;
  return query
  select 'planned_course_study_minutes',t.course_id,sum(t.estimated_minutes)::numeric,'minutes','{}'::jsonb
  from public.study_tasks t where t.user_id=p_user_id and t.status<>'cancelled' and t.course_id is not null
    and t.scheduled_start>=v_start and t.scheduled_start<v_end group by t.course_id;
end;$$;

create or replace function private.analytics_period_bounds(
  p_user_id uuid,p_range text,p_reference timestamptz
)
returns table(period_start date,period_end date,timezone text,utc_start timestamptz,utc_end timestamptz)
language plpgsql security definer set search_path='' stable as $$
declare v_timezone text;v_local date;v_week_start date;v_week_end date;v_ws smallint;v_us timestamptz;v_ue timestamptz;
begin
  select b.week_start,b.week_end,b.timezone,b.week_starts_on,b.utc_start,b.utc_end
    into v_week_start,v_week_end,v_timezone,v_ws,v_us,v_ue
  from private.analytics_week_bounds(p_user_id,(p_reference at time zone coalesce((select p.timezone from public.profiles p where p.id=p_user_id),'UTC'))::date) b;
  v_local:=(p_reference at time zone v_timezone)::date;
  if p_range='today' then period_start:=v_local;period_end:=v_local;
  elsif p_range='this_week' then period_start:=v_week_start;period_end:=v_week_end;
  elsif p_range='last_4_weeks' then period_start:=v_week_start-21;period_end:=v_week_end;
  elsif p_range='this_term' then
    period_start:=make_date(extract(year from v_local)::integer,case when extract(month from v_local)<=6 then 1 else 7 end,1);
    period_end:=(period_start+interval '6 months'-interval '1 day')::date;
  else raise exception 'INVALID_ANALYTICS_RANGE';end if;
  timezone:=v_timezone;
  utc_start:=period_start::timestamp at time zone v_timezone;
  utc_end:=(period_end+1)::timestamp at time zone v_timezone;
  return next;
end;$$;

create or replace function private.analytics_snapshot_core(
  p_user_id uuid,p_range text,p_reference timestamptz
)
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare b record;v_days integer;v_previous_start date;v_previous_end date;v_metrics jsonb;v_courses jsonb;v_comparison jsonb;
begin
  select * into b from private.analytics_period_bounds(p_user_id,p_range,p_reference);
  v_days:=b.period_end-b.period_start+1;v_previous_end:=b.period_start-1;v_previous_start:=v_previous_end-v_days+1;
  select coalesce(jsonb_object_agg(m.metric_key,jsonb_build_object('value',m.numeric_value,'unit',m.unit,'metadata',m.metadata_json)),'{}'::jsonb)
    into v_metrics from private.calculate_academic_metrics(p_user_id,b.period_start,b.period_end,b.timezone) m where m.course_id is null;
  select coalesce(jsonb_agg(jsonb_build_object('courseId',m.course_id,'metricKey',m.metric_key,'value',m.numeric_value,'unit',m.unit) order by m.course_id,m.metric_key),'[]'::jsonb)
    into v_courses from private.calculate_academic_metrics(p_user_id,b.period_start,b.period_end,b.timezone) m where m.course_id is not null;
  with current_metrics as (
    select * from private.calculate_academic_metrics(p_user_id,b.period_start,b.period_end,b.timezone)
    where course_id is null and metric_key in ('actual_study_minutes','assignment_completion_rate','quiz_accuracy')
  ), previous_metrics as (
    select * from private.calculate_academic_metrics(p_user_id,v_previous_start,v_previous_end,b.timezone)
    where course_id is null and metric_key in ('actual_study_minutes','assignment_completion_rate','quiz_accuracy')
  )
  select coalesce(jsonb_object_agg(c.metric_key,jsonb_build_object(
    'current',c.numeric_value,'previous',coalesce(p.numeric_value,0),
    'direction',case when c.numeric_value>coalesce(p.numeric_value,0) then 'increase' when c.numeric_value<coalesce(p.numeric_value,0) then 'decrease' else 'stable' end
  )),'{}'::jsonb) into v_comparison from current_metrics c left join previous_metrics p using(metric_key);
  return jsonb_build_object('range',p_range,'periodStart',b.period_start,'periodEnd',b.period_end,
    'timezone',b.timezone,'utcStart',b.utc_start,'utcEnd',b.utc_end,
    'metrics',v_metrics,'courseMetrics',v_courses,'comparison',v_comparison);
end;$$;

create or replace function public.analytics_snapshot(p_range text default 'this_week',p_reference timestamptz default now())
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare v_user uuid:=(select auth.uid());begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  return private.analytics_snapshot_core(v_user,p_range,p_reference);
end;$$;

create or replace function public.analytics_snapshot_for_user(
  p_verified_user_id uuid,p_range text default 'this_week',p_reference timestamptz default now()
)
returns jsonb language plpgsql security definer set search_path='' stable as $$
begin
  if coalesce((select auth.role()),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if p_verified_user_id is null or not exists(select 1 from auth.users u where u.id=p_verified_user_id) then raise exception 'VERIFIED_USER_REQUIRED';end if;
  return private.analytics_snapshot_core(p_verified_user_id,p_range,p_reference);
end;$$;

create or replace function private.generate_weekly_report_core(
  p_user_id uuid,p_reference_date date,p_narrative text default null,
  p_provider text default null,p_model text default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare b record;v_report uuid;v_actual numeric:=0;v_planned numeric:=0;v_assignment numeric:=0;v_quiz numeric:=0;v_risk numeric:=0;
v_prev_actual numeric:=0;v_change numeric:=0;v_direction text;v_narrative text;g record;v_goal_actual numeric;v_goal_rate numeric;
begin
  select * into b from private.analytics_week_bounds(p_user_id,p_reference_date);
  if p_narrative is not null and (char_length(p_narrative)>4000 or p_narrative~'[0-9]') then
    raise exception 'NARRATIVE_NUMBERS_NOT_ALLOWED';
  end if;
  insert into public.weekly_reports(user_id,week_start,week_end,timezone,week_starts_on,status)
  values(p_user_id,b.week_start,b.week_end,b.timezone,b.week_starts_on,'generating')
  on conflict(user_id,week_start) do update set status='generating',timezone=excluded.timezone,week_starts_on=excluded.week_starts_on
  returning id into v_report;
  delete from public.weekly_report_metrics m where m.weekly_report_id=v_report and m.user_id=p_user_id;
  insert into public.weekly_report_metrics(weekly_report_id,user_id,metric_key,course_id,numeric_value,unit,metadata_json)
  select v_report,p_user_id,m.metric_key,m.course_id,m.numeric_value,m.unit,m.metadata_json
  from private.calculate_academic_metrics(p_user_id,b.week_start,b.week_end,b.timezone) m;

  select coalesce(max(numeric_value) filter(where metric_key='actual_study_minutes'),0),
    coalesce(max(numeric_value) filter(where metric_key='planned_study_minutes'),0),
    coalesce(max(numeric_value) filter(where metric_key='assignment_completion_rate'),0),
    coalesce(max(numeric_value) filter(where metric_key='quiz_accuracy'),0),
    coalesce(max(numeric_value) filter(where metric_key='attendance_risk_count'),0)
  into v_actual,v_planned,v_assignment,v_quiz,v_risk
  from public.weekly_report_metrics where weekly_report_id=v_report and course_id is null;
  select coalesce(max(numeric_value) filter(where metric_key='actual_study_minutes'),0) into v_prev_actual
  from private.calculate_academic_metrics(p_user_id,b.week_start-7,b.week_start-1,b.timezone);
  v_change:=case when v_prev_actual=0 then case when v_actual=0 then 0 else 100 end else round((v_actual-v_prev_actual)/v_prev_actual*100,2) end;
  v_direction:=case when v_actual>v_prev_actual then 'increase' when v_actual<v_prev_actual then 'decrease' else 'stable' end;
  insert into public.weekly_report_metrics(weekly_report_id,user_id,metric_key,numeric_value,unit,metadata_json)
  values(v_report,p_user_id,'actual_study_minutes_change',v_change,'percent',jsonb_build_object('previousValue',v_prev_actual,'currentValue',v_actual,'direction',v_direction));

  for g in select * from public.academic_goals a where a.user_id=p_user_id and a.status in ('active','achieved')
    and a.period_start<=b.week_end and a.period_end>=b.week_start loop
    v_goal_actual:=case g.goal_type
      when 'weekly_study_minutes' then v_actual
      when 'assignment_completion_rate' then v_assignment
      when 'quiz_accuracy' then v_quiz
      when 'attendance_limit' then coalesce((select numeric_value from public.weekly_report_metrics where weekly_report_id=v_report and metric_key='attendance_absence_count' and course_id is null),0)
      when 'course_study_minutes' then coalesce((select numeric_value from public.weekly_report_metrics where weekly_report_id=v_report and metric_key='course_study_minutes' and course_id=g.course_id),0)
      else 0 end;
    v_goal_rate:=case when g.goal_type='attendance_limit' then case when v_goal_actual<=g.target_value then 100 else round(g.target_value/nullif(v_goal_actual,0)*100,2) end
      when g.target_value=0 then case when v_goal_actual=0 then 100 else 0 end else least(100,round(v_goal_actual/g.target_value*100,2)) end;
    insert into public.weekly_report_metrics(weekly_report_id,user_id,metric_key,course_id,academic_goal_id,numeric_value,unit,metadata_json)
    values(v_report,p_user_id,'goal_achievement_rate',g.course_id,g.id,v_goal_rate,'percent',
      jsonb_build_object('goalType',g.goal_type,'target',g.target_value,'actual',v_goal_actual));
    if v_goal_rate>=100 and g.status='active' then update public.academic_goals set status='achieved' where id=g.id and user_id=p_user_id;end if;
  end loop;

  v_narrative:=case when p_narrative is not null then btrim(p_narrative)||' Sayısal ayrıntılar doğrulanmış metrik kartlarında sunulur.'
    else format('Bu hafta %s dakika çalıştın; planlanan süre %s dakikaydı. Ödev tamamlama oranı %s%%, quiz doğruluğu %s%%.',v_actual,v_planned,v_assignment,v_quiz) end;
  update public.weekly_reports set status='ready',generated_at=now(),narrative=v_narrative,
    narrative_provider=case when p_narrative is null then 'deterministic' else coalesce(nullif(p_provider,''),'mock') end,
    narrative_model=case when p_narrative is null then 'weekly-template-v1' else left(p_model,120) end
  where id=v_report and user_id=p_user_id;

  insert into public.notifications(user_id,notification_type,title,body,related_entity_type,related_entity_id,idempotency_key,priority)
  values(p_user_id,'weekly_report_ready','Haftalık raporun hazır',format('%s – %s haftası için akademik raporun hazır.',b.week_start,b.week_end),'weekly_report',v_report,'weekly-report:'||b.week_start||':ready','normal')
  on conflict(user_id,idempotency_key) do nothing;
  if v_risk>0 then
    insert into public.notifications(user_id,notification_type,title,body,related_entity_type,related_entity_id,idempotency_key,priority)
    values(p_user_id,'attendance_risk','Devamsızlık riski','Haftalık raporunda dikkat gerektiren devamsızlık riski bulunuyor.','weekly_report',v_report,'weekly-report:'||b.week_start||':attendance-risk','critical')
    on conflict(user_id,idempotency_key) do nothing;
  end if;
  if v_prev_actual>0 and v_actual<v_prev_actual*0.75 then
    insert into public.notifications(user_id,notification_type,title,body,related_entity_type,related_entity_id,idempotency_key,priority)
    values(p_user_id,'academic_regression','Çalışma süresi geriledi','Çalışma süren önceki eşit döneme göre belirgin biçimde azaldı.','weekly_report',v_report,'weekly-report:'||b.week_start||':regression','high')
    on conflict(user_id,idempotency_key) do nothing;
  end if;
  insert into public.notifications(user_id,notification_type,title,body,related_entity_type,related_entity_id,idempotency_key,priority)
  select p_user_id,'goal_achieved','Akademik hedef tamamlandı','Haftalık akademik hedeflerinden biri tamamlandı.','academic_goal',m.academic_goal_id,
    'weekly-report:'||b.week_start||':goal:'||m.academic_goal_id,'normal'
  from public.weekly_report_metrics m where m.weekly_report_id=v_report and m.metric_key='goal_achievement_rate' and m.numeric_value>=100
  on conflict(user_id,idempotency_key) do nothing;
  return v_report;
end;$$;

alter table public.notifications drop constraint notifications_type_allowed;
alter table public.notifications add constraint notifications_type_allowed check(notification_type in (
  'daily_summary','evening_review','assignment_reminder','exam_reminder','study_plan',
  'critical_integration_error','test','weekly_report_ready','academic_regression','attendance_risk','goal_achieved'
));
alter table public.notifications drop constraint notifications_entity_type_allowed;
alter table public.notifications add constraint notifications_entity_type_allowed check(
  related_entity_type is null or related_entity_type in (
    'assignment','exam','study_task','calendar_connection','weekly_report','academic_goal'
  )
);

insert into public.notification_templates(
  template_key,channel,subject_template,title_template,body_text_template,body_html_template
) values
('weekly_report_ready','email','Haftalık Akademik Rapor','Haftalık raporun hazır','Haftalık akademik raporunuz hazır.','<h1>Haftalık Akademik Rapor</h1><p>Doğrulanmış metriklerinizi uygulamada inceleyin.</p>'),
('academic_regression','email','Akademik İlerleme Uyarısı','Çalışma süresi geriledi','Önceki eşit döneme göre belirgin bir gerileme görüldü.','<h1>Akademik İlerleme Uyarısı</h1><p>Haftalık raporunuzu inceleyin.</p>'),
('attendance_risk','email','Devamsızlık Riski','Devamsızlık riski','Dikkat gerektiren bir devamsızlık riski bulunuyor.','<h1>Devamsızlık Riski</h1><p>Devam durumunuzu inceleyin.</p>'),
('goal_achieved','email','Akademik Hedef Tamamlandı','Hedef tamamlandı','Akademik hedeflerinizden biri tamamlandı.','<h1>Hedef Tamamlandı</h1><p>İlerlemenizi kutluyoruz.</p>'),
('weekly_report_ready','push',null,'Haftalık raporun hazır','Doğrulanmış haftalık metriklerini incele.',null),
('academic_regression','push',null,'Çalışma süresi geriledi','Haftalık raporunu incele.',null),
('attendance_risk','push',null,'Devamsızlık riski','Devam durumunu kontrol et.',null),
('goal_achieved','push',null,'Hedef tamamlandı','Akademik hedeflerinden biri tamamlandı.',null);

create or replace function public.generate_weekly_report(p_reference_date date default current_date)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v_report uuid;b record;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  v_report:=private.generate_weekly_report_core(v_user,p_reference_date,null,null,null);
  select * into b from private.analytics_week_bounds(v_user,p_reference_date);
  insert into public.analytics_generation_jobs(user_id,week_start,week_end,idempotency_key,status,completed_at)
  values(v_user,b.week_start,b.week_end,'weekly-report:'||b.week_start,'completed',now())
  on conflict(user_id,idempotency_key) do update set status='completed',completed_at=now(),last_error_code=null;
  return v_report;
end;$$;

create or replace function public.request_weekly_report(p_reference_date date default current_date)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v_job uuid;b record;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  select * into b from private.analytics_week_bounds(v_user,p_reference_date);
  insert into public.analytics_generation_jobs(user_id,week_start,week_end,idempotency_key,status)
  values(v_user,b.week_start,b.week_end,'weekly-report:'||b.week_start,'pending')
  on conflict(user_id,idempotency_key) do update set status=case when public.analytics_generation_jobs.status='completed' then 'completed' else 'pending' end,last_error_code=null
  returning id into v_job;return v_job;
end;$$;

create or replace function public.claim_analytics_job(p_verified_user_id uuid,p_worker text)
returns public.analytics_generation_jobs language plpgsql security definer set search_path='' as $$
declare v public.analytics_generation_jobs;
begin
  if coalesce((select auth.role()),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if p_verified_user_id is null or not exists(select 1 from auth.users where id=p_verified_user_id) then raise exception 'VERIFIED_USER_REQUIRED';end if;
  if char_length(p_worker) not between 1 and 100 then raise exception 'INVALID_WORKER';end if;
  select * into v from public.analytics_generation_jobs j where j.user_id=p_verified_user_id and j.status in ('pending','failed')
  order by j.created_at for update skip locked limit 1;
  if v.id is null then return null;end if;
  update public.analytics_generation_jobs set status='processing',claimed_at=now(),claimed_by=p_worker,attempt_count=attempt_count+1,last_error_code=null
  where id=v.id and user_id=p_verified_user_id returning * into v;return v;
end;$$;

create or replace function public.complete_analytics_job(
  p_job_id uuid,p_verified_user_id uuid,p_narrative text default null,p_provider text default null,p_model text default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_job public.analytics_generation_jobs;v_report uuid;
begin
  if coalesce((select auth.role()),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if p_verified_user_id is null or not exists(select 1 from auth.users where id=p_verified_user_id) then raise exception 'VERIFIED_USER_REQUIRED';end if;
  select * into v_job from public.analytics_generation_jobs where id=p_job_id and user_id=p_verified_user_id for update;
  if v_job.id is null or v_job.status not in ('processing','completed') then raise exception 'ANALYTICS_JOB_NOT_CLAIMED';end if;
  if v_job.status='completed' then return (select id from public.weekly_reports where user_id=p_verified_user_id and week_start=v_job.week_start);end if;
  v_report:=private.generate_weekly_report_core(p_verified_user_id,v_job.week_start,p_narrative,p_provider,p_model);
  update public.analytics_generation_jobs set status='completed',completed_at=now(),claimed_at=null,claimed_by=null,last_error_code=null
  where id=p_job_id and user_id=p_verified_user_id;return v_report;
end;$$;

create or replace function public.fail_analytics_job(p_job_id uuid,p_verified_user_id uuid,p_error_code text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if coalesce((select auth.role()),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if p_verified_user_id is null or not exists(select 1 from auth.users where id=p_verified_user_id) then raise exception 'VERIFIED_USER_REQUIRED';end if;
  update public.analytics_generation_jobs set status='failed',claimed_at=null,claimed_by=null,last_error_code=left(coalesce(p_error_code,'ANALYTICS_FAILED'),100)
  where id=p_job_id and user_id=p_verified_user_id;
  if not found then raise exception 'ANALYTICS_JOB_NOT_FOUND';end if;
end;$$;

alter table public.academic_goals enable row level security;
alter table public.weekly_reports enable row level security;
alter table public.weekly_report_metrics enable row level security;
alter table public.analytics_generation_jobs enable row level security;
alter table public.academic_goals force row level security;
alter table public.weekly_reports force row level security;
alter table public.weekly_report_metrics force row level security;
alter table public.analytics_generation_jobs force row level security;

create policy academic_goals_own on public.academic_goals for all to authenticated
using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy weekly_reports_read_own on public.weekly_reports for select to authenticated
using((select auth.uid())=user_id);
create policy weekly_report_metrics_read_own on public.weekly_report_metrics for select to authenticated
using((select auth.uid())=user_id);
create policy analytics_jobs_read_own on public.analytics_generation_jobs for select to authenticated
using((select auth.uid())=user_id);

revoke all on public.academic_goals,public.weekly_reports,public.weekly_report_metrics,public.analytics_generation_jobs from public,anon,authenticated;
grant select,insert,update,delete on public.academic_goals to authenticated;
grant select on public.weekly_reports,public.weekly_report_metrics,public.analytics_generation_jobs to authenticated;
grant all on public.academic_goals,public.weekly_reports,public.weekly_report_metrics,public.analytics_generation_jobs to service_role;

revoke all on function public.analytics_snapshot(text,timestamptz),public.analytics_snapshot_for_user(uuid,text,timestamptz),
  public.generate_weekly_report(date),public.request_weekly_report(date),public.claim_analytics_job(uuid,text),
  public.complete_analytics_job(uuid,uuid,text,text,text),public.fail_analytics_job(uuid,uuid,text) from public,anon;
grant execute on function public.analytics_snapshot(text,timestamptz),public.generate_weekly_report(date),public.request_weekly_report(date) to authenticated;
grant execute on function public.analytics_snapshot_for_user(uuid,text,timestamptz),public.claim_analytics_job(uuid,text),
  public.complete_analytics_job(uuid,uuid,text,text,text),public.fail_analytics_job(uuid,uuid,text) to service_role;
