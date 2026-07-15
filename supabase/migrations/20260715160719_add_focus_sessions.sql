-- FAZ 10: server-authoritative focus sessions. Clients render elapsed time locally.
create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  study_task_id uuid,
  course_id uuid,
  method text not null default 'pomodoro_25_5',
  status text not null default 'running',
  focus_minutes integer not null default 25,
  short_break_minutes integer not null default 5,
  long_break_minutes integer not null default 15,
  planned_cycles integer not null default 1,
  completed_cycles integer not null default 0,
  total_focus_seconds integer not null default 0,
  total_break_seconds integer not null default 0,
  interruption_count integer not null default 0,
  focus_rating smallint,
  started_at timestamptz not null default clock_timestamp(),
  paused_at timestamptz,
  ended_at timestamptz,
  last_transition_at timestamptz not null default clock_timestamp(),
  version integer not null default 1,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_sessions_id_user_unique unique(id,user_id),
  constraint study_sessions_user_idempotency unique(user_id,idempotency_key),
  constraint study_sessions_task_owner_fk foreign key(study_task_id,user_id)
    references public.study_tasks(id,user_id) on delete set null (study_task_id),
  constraint study_sessions_course_owner_fk foreign key(course_id,user_id)
    references public.courses(id,user_id) on delete set null (course_id),
  constraint study_sessions_method check(method in ('free','pomodoro_25_5','40_10','50_10','custom')),
  constraint study_sessions_status check(status in ('planned','running','paused','completed','cancelled','abandoned')),
  constraint study_sessions_durations check(focus_minutes between 1 and 240 and short_break_minutes between 0 and 60 and long_break_minutes between 0 and 120),
  constraint study_sessions_counts check(planned_cycles between 1 and 24 and completed_cycles between 0 and planned_cycles and total_focus_seconds>=0 and total_break_seconds>=0 and interruption_count>=0),
  constraint study_sessions_rating check(focus_rating is null or focus_rating between 1 and 5),
  constraint study_sessions_version check(version>0),
  constraint study_sessions_key check(char_length(idempotency_key) between 1 and 200),
  constraint study_sessions_terminal check((status in ('completed','cancelled','abandoned'))=(ended_at is not null))
);

create unique index study_sessions_one_active_per_user on public.study_sessions(user_id)
  where status in ('running','paused');
create index study_sessions_user_history_idx on public.study_sessions(user_id,started_at desc);
create index study_sessions_stale_idx on public.study_sessions(last_transition_at)
  where status in ('running','paused');

create table public.study_session_segments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  sequence_no integer not null,
  segment_type text not null,
  status text not null default 'running',
  planned_seconds integer not null,
  actual_seconds integer not null default 0,
  started_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint study_session_segments_owner_fk foreign key(session_id,user_id)
    references public.study_sessions(id,user_id) on delete cascade,
  constraint study_session_segments_sequence unique(session_id,sequence_no),
  constraint study_session_segments_type check(segment_type in ('focus','short_break','long_break')),
  constraint study_session_segments_status check(status in ('running','paused','completed','skipped')),
  constraint study_session_segments_time check(planned_seconds>=0 and actual_seconds>=0),
  constraint study_session_segments_end check((status in ('completed','skipped'))=(ended_at is not null))
);
create unique index study_session_segments_one_active on public.study_session_segments(session_id)
  where status in ('running','paused');
create index study_session_segments_owner_idx on public.study_session_segments(user_id,session_id,sequence_no);

create table public.study_session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default clock_timestamp(),
  constraint study_session_events_owner_fk foreign key(session_id,user_id)
    references public.study_sessions(id,user_id) on delete cascade,
  constraint study_session_events_key unique(session_id,idempotency_key),
  constraint study_session_events_type check(event_type in ('started','paused','resumed','segment_completed','break_skipped','interrupted','completed','cancelled','recovered')),
  constraint study_session_events_metadata check(jsonb_typeof(metadata)='object' and pg_column_size(metadata)<=8192)
);
create index study_session_events_owner_idx on public.study_session_events(user_id,session_id,occurred_at);

create trigger study_sessions_set_updated_at before update on public.study_sessions
for each row execute function private.handle_updated_at();

create or replace function private.lock_own_session(p_session_id uuid,p_expected_version integer)
returns public.study_sessions language plpgsql security definer set search_path='' as $$
declare v public.study_sessions;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select * into v from public.study_sessions where id=p_session_id and user_id=(select auth.uid()) for update;
  if v.id is null then raise exception 'STUDY_SESSION_NOT_FOUND'; end if;
  if v.version<>p_expected_version then raise exception 'STUDY_SESSION_VERSION_CONFLICT'; end if;
  return v;
end; $$;

create or replace function public.start_study_session(
  p_method text default 'pomodoro_25_5', p_focus_minutes integer default 25,
  p_short_break_minutes integer default 5, p_long_break_minutes integer default 15,
  p_planned_cycles integer default 1, p_study_task_id uuid default null,
  p_course_id uuid default null, p_idempotency_key text default null
) returns public.study_sessions language plpgsql security definer set search_path='' as $$
declare v_user uuid := (select auth.uid()); v public.study_sessions;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select * into v from public.study_sessions where user_id=v_user and idempotency_key=p_idempotency_key;
  if v.id is not null then return v; end if;
  insert into public.study_sessions(user_id,study_task_id,course_id,method,focus_minutes,short_break_minutes,long_break_minutes,planned_cycles,idempotency_key)
  values(v_user,p_study_task_id,p_course_id,p_method,p_focus_minutes,p_short_break_minutes,p_long_break_minutes,p_planned_cycles,coalesce(nullif(p_idempotency_key,''),gen_random_uuid()::text)) returning * into v;
  insert into public.study_session_segments(session_id,user_id,sequence_no,segment_type,planned_seconds)
  values(v.id,v_user,1,'focus',p_focus_minutes*60);
  insert into public.study_session_events(session_id,user_id,event_type,idempotency_key)
  values(v.id,v_user,'started','start');
  return v;
exception when unique_violation then
  raise exception 'ACTIVE_STUDY_SESSION_EXISTS';
end; $$;

create or replace function public.pause_study_session(p_session_id uuid,p_expected_version integer,p_idempotency_key text)
returns public.study_sessions language plpgsql security definer set search_path='' as $$
declare v public.study_sessions;
begin
  v:=private.lock_own_session(p_session_id,p_expected_version);
  if v.status='paused' then return v; end if;
  if v.status<>'running' then raise exception 'INVALID_STUDY_SESSION_TRANSITION'; end if;
  update public.study_session_segments set status='paused',actual_seconds=actual_seconds+greatest(0,extract(epoch from (clock_timestamp()-started_at))::integer)
    where session_id=v.id and status='running';
  update public.study_sessions set status='paused',paused_at=clock_timestamp(),last_transition_at=clock_timestamp(),version=version+1 where id=v.id returning * into v;
  insert into public.study_session_events(session_id,user_id,event_type,idempotency_key) values(v.id,v.user_id,'paused',p_idempotency_key) on conflict do nothing;
  return v;
end; $$;

create or replace function public.resume_study_session(p_session_id uuid,p_expected_version integer,p_idempotency_key text)
returns public.study_sessions language plpgsql security definer set search_path='' as $$
declare v public.study_sessions;
begin
  v:=private.lock_own_session(p_session_id,p_expected_version);
  if v.status='running' then return v; end if;
  if v.status<>'paused' then raise exception 'INVALID_STUDY_SESSION_TRANSITION'; end if;
  update public.study_session_segments set status='running',started_at=clock_timestamp() where session_id=v.id and status='paused';
  update public.study_sessions set status='running',paused_at=null,last_transition_at=clock_timestamp(),version=version+1 where id=v.id returning * into v;
  insert into public.study_session_events(session_id,user_id,event_type,idempotency_key) values(v.id,v.user_id,'resumed',p_idempotency_key) on conflict do nothing;
  return v;
end; $$;

create or replace function public.complete_study_session_segment(p_session_id uuid,p_expected_version integer,p_idempotency_key text)
returns public.study_sessions language plpgsql security definer set search_path='' as $$
declare v public.study_sessions; s public.study_session_segments; v_actual int; v_next text; v_cycles int;
begin
  v:=private.lock_own_session(p_session_id,p_expected_version);
  if v.status not in ('running','paused') then raise exception 'INVALID_STUDY_SESSION_TRANSITION'; end if;
  select * into s from public.study_session_segments where session_id=v.id and status in ('running','paused') for update;
  if s.id is null then raise exception 'ACTIVE_SEGMENT_NOT_FOUND'; end if;
  v_actual:=s.actual_seconds+case when s.status='running' then greatest(0,extract(epoch from (clock_timestamp()-s.started_at))::integer) else 0 end;
  update public.study_session_segments set status='completed',actual_seconds=v_actual,ended_at=clock_timestamp() where id=s.id;
  v_cycles:=v.completed_cycles+case when s.segment_type='focus' then 1 else 0 end;
  if s.segment_type='focus' then v_next:=case when v_cycles%4=0 then 'long_break' else 'short_break' end; else v_next:='focus'; end if;
  update public.study_sessions set completed_cycles=v_cycles,total_focus_seconds=total_focus_seconds+case when s.segment_type='focus' then v_actual else 0 end,total_break_seconds=total_break_seconds+case when s.segment_type<>'focus' then v_actual else 0 end,last_transition_at=clock_timestamp(),version=version+1 where id=v.id returning * into v;
  if s.segment_type<>'focus' or v_cycles<v.planned_cycles then
    insert into public.study_session_segments(session_id,user_id,sequence_no,segment_type,planned_seconds)
    values(v.id,v.user_id,s.sequence_no+1,v_next,(case v_next when 'focus' then v.focus_minutes when 'short_break' then v.short_break_minutes else v.long_break_minutes end)*60);
  else
    update public.study_sessions set status='completed',ended_at=clock_timestamp(),version=version+1 where id=v.id returning * into v;
    update public.study_tasks set status='completed',completed_at=clock_timestamp() where id=v.study_task_id and user_id=v.user_id;
  end if;
  insert into public.study_session_events(session_id,user_id,event_type,idempotency_key,metadata) values(v.id,v.user_id,'segment_completed',p_idempotency_key,jsonb_build_object('segmentType',s.segment_type)) on conflict do nothing;
  insert into public.notifications(user_id,notification_type,title,body,related_entity_type,related_entity_id,channels,idempotency_key)
  values(v.user_id,'study_plan',case when s.segment_type='focus' then 'Odak bölümü tamamlandı' else 'Mola tamamlandı' end,
    case when s.segment_type='focus' then 'Sıradaki mola veya döngü için hazırsınız.' else 'Yeni odak bölümüne başlayabilirsiniz.' end,
    case when v.study_task_id is null then null else 'study_task' end,v.study_task_id,array['push']::text[],'study-segment:'||s.id||':completed')
  on conflict(user_id,idempotency_key) do nothing;
  return v;
end; $$;

create or replace function public.skip_study_session_break(p_session_id uuid,p_expected_version integer,p_idempotency_key text)
returns public.study_sessions language plpgsql security definer set search_path='' as $$
declare v public.study_sessions; s public.study_session_segments;
begin
  v:=private.lock_own_session(p_session_id,p_expected_version);
  select * into s from public.study_session_segments where session_id=v.id and status in ('running','paused') for update;
  if s.segment_type not in ('short_break','long_break') then raise exception 'ACTIVE_SEGMENT_IS_NOT_BREAK'; end if;
  update public.study_session_segments set status='skipped',ended_at=clock_timestamp() where id=s.id;
  insert into public.study_session_segments(session_id,user_id,sequence_no,segment_type,planned_seconds) values(v.id,v.user_id,s.sequence_no+1,'focus',v.focus_minutes*60);
  update public.study_sessions set status='running',paused_at=null,last_transition_at=clock_timestamp(),version=version+1 where id=v.id returning * into v;
  insert into public.study_session_events(session_id,user_id,event_type,idempotency_key) values(v.id,v.user_id,'break_skipped',p_idempotency_key) on conflict do nothing;
  return v;
end; $$;

create or replace function public.add_study_session_interruption(p_session_id uuid,p_expected_version integer,p_idempotency_key text,p_note text default null)
returns public.study_sessions language plpgsql security definer set search_path='' as $$
declare v public.study_sessions;
begin
  v:=private.lock_own_session(p_session_id,p_expected_version);
  if v.status not in ('running','paused') then raise exception 'INVALID_STUDY_SESSION_TRANSITION'; end if;
  insert into public.study_session_events(session_id,user_id,event_type,idempotency_key,metadata) values(v.id,v.user_id,'interrupted',p_idempotency_key,jsonb_build_object('note',left(coalesce(p_note,''),500))) on conflict do nothing;
  if found then update public.study_sessions set interruption_count=interruption_count+1,version=version+1 where id=v.id returning * into v; end if;
  return v;
end; $$;

create or replace function private.finish_study_session(p_session_id uuid,p_expected_version integer,p_status text,p_rating smallint,p_key text)
returns public.study_sessions language plpgsql security definer set search_path='' as $$
declare v public.study_sessions; s public.study_session_segments; a int;
begin
  v:=private.lock_own_session(p_session_id,p_expected_version);
  if p_status not in ('completed','cancelled') or v.status not in ('running','paused') then raise exception 'INVALID_STUDY_SESSION_TRANSITION'; end if;
  select * into s from public.study_session_segments where session_id=v.id and status in ('running','paused') for update;
  if s.id is not null then
    a:=s.actual_seconds+case when s.status='running' then greatest(0,extract(epoch from (clock_timestamp()-s.started_at))::integer) else 0 end;
    update public.study_session_segments set status=case when p_status='completed' then 'completed' else 'skipped' end,actual_seconds=a,ended_at=clock_timestamp() where id=s.id;
    update public.study_sessions set total_focus_seconds=total_focus_seconds+case when s.segment_type='focus' then a else 0 end,total_break_seconds=total_break_seconds+case when s.segment_type<>'focus' then a else 0 end where id=v.id;
  end if;
  update public.study_sessions set status=p_status,focus_rating=p_rating,ended_at=clock_timestamp(),paused_at=null,last_transition_at=clock_timestamp(),version=version+1 where id=v.id returning * into v;
  insert into public.study_session_events(session_id,user_id,event_type,idempotency_key) values(v.id,v.user_id,p_status,p_key) on conflict do nothing;
  return v;
end; $$;
create or replace function public.complete_study_session(p_session_id uuid,p_expected_version integer,p_focus_rating smallint,p_idempotency_key text)
returns public.study_sessions language sql security definer set search_path='' as $$ select private.finish_study_session(p_session_id,p_expected_version,'completed',p_focus_rating,p_idempotency_key); $$;
create or replace function public.cancel_study_session(p_session_id uuid,p_expected_version integer,p_idempotency_key text)
returns public.study_sessions language sql security definer set search_path='' as $$ select private.finish_study_session(p_session_id,p_expected_version,'cancelled',null,p_idempotency_key); $$;

create or replace function public.recover_stale_study_sessions(p_stale_after interval default interval '12 hours')
returns integer language plpgsql security definer set search_path='' as $$
declare n int;
begin
  if current_user not in ('service_role','postgres') then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501'; end if;
  update public.study_sessions set status='abandoned',ended_at=clock_timestamp(),version=version+1 where status in ('running','paused') and last_transition_at<clock_timestamp()-greatest(p_stale_after,interval '1 hour');
  get diagnostics n=row_count; return n;
end; $$;

alter table public.study_sessions enable row level security;
alter table public.study_session_segments enable row level security;
alter table public.study_session_events enable row level security;
alter table public.study_sessions force row level security;
alter table public.study_session_segments force row level security;
alter table public.study_session_events force row level security;
create policy study_sessions_select_own on public.study_sessions for select to authenticated using((select auth.uid())=user_id);
create policy study_segments_select_own on public.study_session_segments for select to authenticated using((select auth.uid())=user_id);
create policy study_events_select_own on public.study_session_events for select to authenticated using((select auth.uid())=user_id);
revoke all on public.study_sessions,public.study_session_segments,public.study_session_events from public,anon,authenticated;
grant select on public.study_sessions,public.study_session_segments,public.study_session_events to authenticated;
grant all on public.study_sessions,public.study_session_segments,public.study_session_events to service_role;
revoke all on all functions in schema public from public,anon;
grant execute on function public.start_study_session(text,integer,integer,integer,integer,uuid,uuid,text),public.pause_study_session(uuid,integer,text),public.resume_study_session(uuid,integer,text),public.complete_study_session_segment(uuid,integer,text),public.skip_study_session_break(uuid,integer,text),public.add_study_session_interruption(uuid,integer,text,text),public.complete_study_session(uuid,integer,smallint,text),public.cancel_study_session(uuid,integer,text) to authenticated;
grant execute on function public.recover_stale_study_sessions(interval) to service_role;
