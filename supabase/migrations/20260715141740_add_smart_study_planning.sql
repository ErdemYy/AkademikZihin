-- FAZ 8: deterministic, user-approved smart study plans.

create table public.study_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  daily_max_minutes integer not null default 180,
  preferred_block_minutes integer not null default 45,
  short_break_minutes integer not null default 10,
  long_break_minutes integer not null default 25,
  earliest_start_time time not null default '09:00',
  latest_end_time time not null default '22:00',
  preferred_days smallint[] not null default array[1,2,3,4,5,6]::smallint[],
  minimum_gap_minutes integer not null default 10,
  auto_reschedule_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_preferences_daily_limit check (daily_max_minutes between 30 and 720),
  constraint study_preferences_block check (preferred_block_minutes between 15 and 180),
  constraint study_preferences_breaks check (
    short_break_minutes between 0 and 60 and long_break_minutes between 0 and 120
  ),
  constraint study_preferences_time_order check (earliest_start_time < latest_end_time),
  constraint study_preferences_days check (
    cardinality(preferred_days) between 1 and 7
    and preferred_days <@ array[0,1,2,3,4,5,6]::smallint[]
  ),
  constraint study_preferences_gap check (minimum_gap_minutes between 0 and 120)
);

create table public.study_plan_generation_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  status text not null default 'pending',
  provider_mode text not null default 'deterministic',
  idempotency_key text not null,
  input_hash text,
  claimed_at timestamptz,
  claimed_by text,
  completed_at timestamptz,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_generation_user_idempotency unique (user_id, idempotency_key),
  constraint study_generation_period check (
    period_end >= period_start and period_end <= period_start + 13
  ),
  constraint study_generation_status check (status in ('pending','processing','completed','failed')),
  constraint study_generation_provider check (provider_mode in ('deterministic','ai','fallback')),
  constraint study_generation_hash check (input_hash is null or input_hash ~ '^[a-f0-9]{64}$'),
  constraint study_generation_claim check (
    (status = 'processing' and claimed_at is not null and claimed_by is not null)
    or status <> 'processing'
  ),
  constraint study_generation_lengths check (
    char_length(idempotency_key) between 1 and 200
    and (claimed_by is null or char_length(claimed_by) <= 100)
    and (error_code is null or char_length(error_code) <= 100)
  )
);

create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  generation_request_id uuid not null unique references public.study_plan_generation_requests (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft',
  generated_by text not null default 'deterministic',
  version integer not null default 1,
  explanation text,
  approved_at timestamptz,
  rejected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_plans_id_user_unique unique (id, user_id),
  constraint study_plans_period check (period_end >= period_start and period_end <= period_start + 13),
  constraint study_plans_status check (status in (
    'draft','awaiting_approval','approved','active','completed','rejected','superseded'
  )),
  constraint study_plans_generated_by check (generated_by in ('deterministic','ai','fallback')),
  constraint study_plans_version check (version > 0),
  constraint study_plans_decision check (
    (approved_at is null or rejected_at is null)
    and (status not in ('approved','active','completed') or approved_at is not null)
    and (status <> 'rejected' or rejected_at is not null)
  ),
  constraint study_plans_explanation_length check (
    explanation is null or char_length(explanation) <= 4000
  )
);

alter table public.study_plan_generation_requests
  add constraint study_generation_plan_owner_unique unique (id, user_id);

alter table public.study_plans
  add constraint study_plans_request_owner_fk foreign key (generation_request_id, user_id)
  references public.study_plan_generation_requests (id, user_id) on delete cascade;

alter table public.assignments add constraint assignments_id_user_unique unique (id,user_id);
alter table public.exams add constraint exams_id_user_unique unique (id,user_id);

create table public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  study_plan_id uuid not null,
  course_id uuid,
  assignment_id uuid,
  exam_id uuid,
  source_block_index integer not null default 0,
  title text not null,
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  estimated_minutes integer not null,
  priority_score numeric(6,3) not null,
  status text not null default 'planned',
  calendar_event_id text,
  reschedule_count integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_tasks_id_user_unique unique (id, user_id),
  constraint study_tasks_plan_owner_fk foreign key (study_plan_id, user_id)
    references public.study_plans (id, user_id) on delete cascade,
  constraint study_tasks_course_owner_fk foreign key (course_id, user_id)
    references public.courses (id, user_id) on delete set null (course_id),
  constraint study_tasks_assignment_owner_fk foreign key (assignment_id, user_id)
    references public.assignments (id, user_id) on delete set null (assignment_id),
  constraint study_tasks_exam_owner_fk foreign key (exam_id, user_id)
    references public.exams (id, user_id) on delete set null (exam_id),
  constraint study_tasks_one_source check (
    (assignment_id is not null and exam_id is null)
    or (assignment_id is null and exam_id is not null)
  ),
  constraint study_tasks_interval check (
    scheduled_end > scheduled_start
    and estimated_minutes = extract(epoch from (scheduled_end - scheduled_start))::integer / 60
    and estimated_minutes between 15 and 240
  ),
  constraint study_tasks_priority check (priority_score between 0 and 100),
  constraint study_tasks_status check (status in (
    'planned','in_progress','completed','missed','cancelled','reschedule_requested'
  )),
  constraint study_tasks_reschedules check (reschedule_count between 0 and 100),
  constraint study_tasks_completion check (
    (status = 'completed' and completed_at is not null) or status <> 'completed'
  ),
  constraint study_tasks_lengths check (
    char_length(title) between 1 and 300
    and (calendar_event_id is null or char_length(calendar_event_id) <= 512)
  )
);

create index study_generation_dispatch_idx on public.study_plan_generation_requests (created_at)
  where status in ('pending','failed');
create index study_plans_user_period_idx on public.study_plans (user_id, period_start, period_end, created_at desc);
create unique index study_plans_one_current_period on public.study_plans (user_id, period_start, period_end)
  where status in ('draft','awaiting_approval','approved','active');
create index study_tasks_user_time_idx on public.study_tasks (user_id, scheduled_start, scheduled_end);
create index study_tasks_plan_idx on public.study_tasks (study_plan_id, scheduled_start);
create unique index study_tasks_assignment_block_unique
  on public.study_tasks (study_plan_id,assignment_id,source_block_index) where assignment_id is not null;
create unique index study_tasks_exam_block_unique
  on public.study_tasks (study_plan_id,exam_id,source_block_index) where exam_id is not null;
create index study_tasks_reschedule_idx on public.study_tasks (user_id, updated_at)
  where status in ('missed','reschedule_requested');

create trigger study_preferences_set_updated_at before update on public.study_preferences
for each row execute function private.handle_updated_at();
create trigger study_generation_set_updated_at before update on public.study_plan_generation_requests
for each row execute function private.handle_updated_at();
create trigger study_plans_set_updated_at before update on public.study_plans
for each row execute function private.handle_updated_at();
create trigger study_tasks_set_updated_at before update on public.study_tasks
for each row execute function private.handle_updated_at();

insert into public.study_preferences (user_id)
select id from auth.users on conflict (user_id) do nothing;

create or replace function private.ensure_study_preferences()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.study_preferences (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
create trigger auth_users_ensure_study_preferences
after insert on auth.users for each row execute function private.ensure_study_preferences();

create or replace function public.request_study_plan_generation(
  p_period_start date,
  p_period_end date,
  p_idempotency_key text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid()); v_request_id uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_period_start < current_date or p_period_end < p_period_start or p_period_end > p_period_start + 13 then
    raise exception 'INVALID_STUDY_PLAN_PERIOD';
  end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) not between 1 and 200 then
    raise exception 'INVALID_IDEMPOTENCY_KEY';
  end if;
  insert into public.study_plan_generation_requests (
    user_id,period_start,period_end,idempotency_key
  ) values (v_user_id,p_period_start,p_period_end,p_idempotency_key)
  on conflict (user_id,idempotency_key) do update set updated_at = now()
  returning id into v_request_id;
  return v_request_id;
end;
$$;

create or replace function public.claim_study_plan_generation(
  p_request_id uuid,
  p_worker_id text
) returns public.study_plan_generation_requests
language plpgsql security definer set search_path = '' as $$
declare v_request public.study_plan_generation_requests;
begin
  if p_worker_id is null or char_length(p_worker_id) not between 1 and 100 then
    raise exception 'INVALID_WORKER_ID';
  end if;
  update public.study_plan_generation_requests set
    status='processing', claimed_at=now(), claimed_by=p_worker_id, error_code=null
  where id=p_request_id and status in ('pending','failed')
  returning * into v_request;
  return v_request;
end;
$$;

create or replace function public.persist_study_plan_draft(
  p_request_id uuid,
  p_worker_id text,
  p_generated_by text,
  p_explanation text,
  p_input_hash text,
  p_tasks jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_request public.study_plan_generation_requests;
  v_plan_id uuid;
  v_task jsonb;
  v_assignment_id uuid;
  v_exam_id uuid;
  v_course_id uuid;
  v_start timestamptz;
  v_end timestamptz;
begin
  if p_generated_by not in ('deterministic','ai','fallback') then raise exception 'INVALID_GENERATOR'; end if;
  if p_input_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_INPUT_HASH'; end if;
  if jsonb_typeof(p_tasks) <> 'array' or jsonb_array_length(p_tasks) > 500 then
    raise exception 'INVALID_STUDY_TASKS';
  end if;
  select * into v_request from public.study_plan_generation_requests
  where id=p_request_id and status='processing' and claimed_by=p_worker_id for update;
  if v_request.id is null then raise exception 'GENERATION_REQUEST_NOT_CLAIMED'; end if;

  update public.study_plans set status='superseded'
  where user_id=v_request.user_id and period_start=v_request.period_start and period_end=v_request.period_end
    and status in ('draft','awaiting_approval','approved','active');
  insert into public.study_plans (
    user_id,generation_request_id,period_start,period_end,status,generated_by,explanation
  ) values (
    v_request.user_id,v_request.id,v_request.period_start,v_request.period_end,
    'awaiting_approval',p_generated_by,left(p_explanation,4000)
  ) returning id into v_plan_id;

  for v_task in select value from jsonb_array_elements(p_tasks) loop
    v_assignment_id := nullif(v_task->>'assignmentId','')::uuid;
    v_exam_id := nullif(v_task->>'examId','')::uuid;
    v_course_id := nullif(v_task->>'courseId','')::uuid;
    v_start := (v_task->>'scheduledStart')::timestamptz;
    v_end := (v_task->>'scheduledEnd')::timestamptz;
    if v_start < now() or v_end <= v_start then raise exception 'INVALID_STUDY_TASK_INTERVAL'; end if;
    if (v_assignment_id is null) = (v_exam_id is null) then raise exception 'INVALID_STUDY_TASK_SOURCE'; end if;
    if v_assignment_id is not null and not exists (
      select 1 from public.assignments where id=v_assignment_id and user_id=v_request.user_id
    ) then raise exception 'STUDY_TASK_OWNER_MISMATCH'; end if;
    if v_exam_id is not null and not exists (
      select 1 from public.exams where id=v_exam_id and user_id=v_request.user_id
    ) then raise exception 'STUDY_TASK_OWNER_MISMATCH'; end if;
    if exists (
      select 1 from public.study_tasks where study_plan_id=v_plan_id
      and scheduled_start < v_end and scheduled_end > v_start
    ) then raise exception 'STUDY_TASK_OVERLAP'; end if;
    if exists (
      select 1 from public.calendar_busy_blocks
      where user_id=v_request.user_id and cache_expires_at>now()
        and starts_at<v_end and ends_at>v_start
    ) then raise exception 'STUDY_TASK_BUSY_CONFLICT'; end if;
    insert into public.study_tasks (
      user_id,study_plan_id,course_id,assignment_id,exam_id,source_block_index,title,
      scheduled_start,scheduled_end,estimated_minutes,priority_score
    ) values (
      v_request.user_id,v_plan_id,v_course_id,v_assignment_id,v_exam_id,
      (v_task->>'blockIndex')::integer,left(v_task->>'title',300),v_start,v_end,
      extract(epoch from (v_end-v_start))::integer/60,(v_task->>'priorityScore')::numeric
    );
  end loop;
  update public.study_plan_generation_requests set
    status='completed',provider_mode=p_generated_by,input_hash=p_input_hash,
    completed_at=now(),claimed_at=null,claimed_by=null
  where id=v_request.id;
  return v_plan_id;
end;
$$;

create or replace function public.approve_own_study_plan(p_plan_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid()); v_task public.study_tasks;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  update public.study_plans set status='superseded'
  where user_id=v_user_id and id<>p_plan_id and status in ('approved','active');
  update public.study_plans set status='active', approved_at=now(), rejected_at=null
  where id=p_plan_id and user_id=v_user_id and status in ('draft','awaiting_approval');
  if not found then return false; end if;
  for v_task in select * from public.study_tasks where study_plan_id=p_plan_id and user_id=v_user_id loop
    perform private.enqueue_calendar_sync(
      v_user_id,'study_task',v_task.id,'upsert',to_jsonb(v_task)-'calendar_event_id'
    );
  end loop;
  return true;
end;
$$;

create or replace function public.reject_own_study_plan(p_plan_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  update public.study_plans set status='rejected', rejected_at=now(), approved_at=null
  where id=p_plan_id and user_id=(select auth.uid()) and status in ('draft','awaiting_approval');
  return found;
end;
$$;

alter table public.calendar_events drop constraint calendar_events_entity_type_allowed;
alter table public.calendar_events add constraint calendar_events_entity_type_allowed check (
  entity_type in ('course_schedule','assignment','exam','study_task')
);
alter table public.calendar_sync_jobs drop constraint calendar_sync_jobs_entity_type_allowed;
alter table public.calendar_sync_jobs add constraint calendar_sync_jobs_entity_type_allowed check (
  entity_type in ('course_schedule','assignment','exam','study_task')
);

create or replace function private.calendar_entity_owned(
  p_user_id uuid,
  p_entity_type text,
  p_entity_id uuid
) returns boolean language sql security invoker set search_path = '' stable as $$
  select case p_entity_type
    when 'course_schedule' then exists (select 1 from public.course_schedules where id=p_entity_id and user_id=p_user_id)
    when 'assignment' then exists (select 1 from public.assignments where id=p_entity_id and user_id=p_user_id)
    when 'exam' then exists (select 1 from public.exams where id=p_entity_id and user_id=p_user_id)
    when 'study_task' then exists (select 1 from public.study_tasks where id=p_entity_id and user_id=p_user_id)
    else false end;
$$;

create or replace function private.study_task_calendar_outbox()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_plan_status text;
begin
  if tg_op = 'DELETE' then
    perform private.enqueue_calendar_sync(old.user_id,'study_task',old.id,'delete',jsonb_build_object('id',old.id,'deleted',true));
    return old;
  end if;
  select status into v_plan_status from public.study_plans where id=new.study_plan_id;
  if v_plan_status='active' then
    perform private.enqueue_calendar_sync(new.user_id,'study_task',new.id,
      case when new.status='cancelled' then 'delete' else 'upsert' end,
      to_jsonb(new)-'calendar_event_id');
  end if;
  return new;
end;
$$;
create trigger study_tasks_calendar_outbox after update or delete on public.study_tasks
for each row execute function private.study_task_calendar_outbox();

alter table public.study_preferences enable row level security;
alter table public.study_plan_generation_requests enable row level security;
alter table public.study_plans enable row level security;
alter table public.study_tasks enable row level security;
alter table public.study_preferences force row level security;
alter table public.study_plan_generation_requests force row level security;
alter table public.study_plans force row level security;
alter table public.study_tasks force row level security;

create policy study_preferences_select_own on public.study_preferences for select to authenticated
using ((select auth.uid())=user_id);
create policy study_preferences_update_own on public.study_preferences for update to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy study_generation_select_own on public.study_plan_generation_requests for select to authenticated
using ((select auth.uid())=user_id);
create policy study_plans_select_own on public.study_plans for select to authenticated
using ((select auth.uid())=user_id);
create policy study_tasks_select_own on public.study_tasks for select to authenticated
using ((select auth.uid())=user_id);
create policy study_tasks_status_update_own on public.study_tasks for update to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

revoke all on table public.study_preferences,public.study_plan_generation_requests,
  public.study_plans,public.study_tasks from public,anon,authenticated;
grant select,update on table public.study_preferences to authenticated;
grant select on table public.study_plan_generation_requests,public.study_plans,public.study_tasks to authenticated;
grant update(status,completed_at) on table public.study_tasks to authenticated;
grant all on table public.study_preferences,public.study_plan_generation_requests,
  public.study_plans,public.study_tasks to service_role;

revoke all on function public.request_study_plan_generation(date,date,text),
  public.claim_study_plan_generation(uuid,text),public.approve_own_study_plan(uuid),
  public.reject_own_study_plan(uuid),
  public.persist_study_plan_draft(uuid,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.request_study_plan_generation(date,date,text),
  public.approve_own_study_plan(uuid),public.reject_own_study_plan(uuid) to authenticated;
grant execute on function public.claim_study_plan_generation(uuid,text),
  public.approve_own_study_plan(uuid),public.reject_own_study_plan(uuid),
  public.persist_study_plan_draft(uuid,text,text,text,text,jsonb) to service_role;
