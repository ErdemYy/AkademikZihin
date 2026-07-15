-- FAZ 11: grades, GPA-ready components and attendance risk.
create table public.grading_schemes (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null, name text not null default 'Varsayılan', scheme_type text not null default 'weighted',
  letter_thresholds jsonb not null default '{"AA":90,"BA":85,"BB":80,"CB":75,"CC":70,"DC":65,"DD":60,"FD":50,"FF":0}'::jsonb,
  target_score numeric(6,2) not null default 70, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint grading_schemes_id_user_unique unique(id,user_id),
  constraint grading_schemes_course_owner_fk foreign key(course_id,user_id) references public.courses(id,user_id) on delete cascade,
  constraint grading_schemes_type check(scheme_type in ('weighted','points','custom')),
  constraint grading_schemes_target check(target_score between 0 and 100),
  constraint grading_schemes_thresholds check(jsonb_typeof(letter_thresholds)='object' and pg_column_size(letter_thresholds)<=4096),
  constraint grading_schemes_name check(char_length(name) between 1 and 100)
);
create unique index grading_schemes_one_active on public.grading_schemes(user_id,course_id) where is_active;
create index grading_schemes_owner_idx on public.grading_schemes(user_id,course_id);

create table public.grade_components (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null, grading_scheme_id uuid, name text not null, category text not null default 'other',
  weight numeric(7,4) not null, max_score numeric(9,2) not null default 100, earned_score numeric(9,2),
  is_extra_credit boolean not null default false, occurred_on date, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint grade_components_id_user_unique unique(id,user_id),
  constraint grade_components_course_owner_fk foreign key(course_id,user_id) references public.courses(id,user_id) on delete cascade,
  constraint grade_components_scheme_owner_fk foreign key(grading_scheme_id,user_id) references public.grading_schemes(id,user_id) on delete set null (grading_scheme_id),
  constraint grade_components_category check(category in ('assignment','quiz','midterm','final','project','participation','other')),
  constraint grade_components_weight check(weight>=0 and weight<=100),
  constraint grade_components_scores check(max_score>0 and (earned_score is null or (earned_score>=0 and (is_extra_credit or earned_score<=max_score)))),
  constraint grade_components_name check(char_length(name) between 1 and 200)
);
create index grade_components_course_idx on public.grade_components(user_id,course_id,occurred_on);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null, attendance_date date not null, status text not null,
  minutes_attended integer, note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint attendance_records_id_user_unique unique(id,user_id),
  constraint attendance_records_course_owner_fk foreign key(course_id,user_id) references public.courses(id,user_id) on delete cascade,
  constraint attendance_records_unique unique(user_id,course_id,attendance_date),
  constraint attendance_records_status check(status in ('present','absent','late','excused','cancelled')),
  constraint attendance_records_minutes check(minutes_attended is null or minutes_attended between 0 and 1440),
  constraint attendance_records_note check(note is null or char_length(note)<=500)
);
create index attendance_records_course_idx on public.attendance_records(user_id,course_id,attendance_date desc);

create table public.attendance_summaries (
  user_id uuid not null references auth.users(id) on delete cascade, course_id uuid not null,
  total_sessions integer not null default 0, attended_sessions numeric(8,2) not null default 0,
  absent_sessions integer not null default 0, excused_sessions integer not null default 0,
  attendance_percent numeric(6,2) not null default 100, required_percent numeric(6,2) not null default 70,
  allowed_absences integer not null default 0, remaining_absences integer not null default 0,
  risk_status text not null default 'safe', last_calculated_at timestamptz not null default now(),
  primary key(user_id,course_id),
  constraint attendance_summaries_course_owner_fk foreign key(course_id,user_id) references public.courses(id,user_id) on delete cascade,
  constraint attendance_summaries_counts check(total_sessions>=0 and attended_sessions>=0 and absent_sessions>=0 and excused_sessions>=0 and allowed_absences>=0),
  constraint attendance_summaries_percent check(attendance_percent between 0 and 100 and required_percent between 1 and 100),
  constraint attendance_summaries_risk check(risk_status in ('safe','warning','critical','limit_exceeded'))
);

create trigger grading_schemes_set_updated_at before update on public.grading_schemes for each row execute function private.handle_updated_at();
create trigger grade_components_set_updated_at before update on public.grade_components for each row execute function private.handle_updated_at();
create trigger attendance_records_set_updated_at before update on public.attendance_records for each row execute function private.handle_updated_at();

create or replace function public.course_grade_snapshot(p_course_id uuid,p_target_score numeric default null)
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare v_user uuid := (select auth.uid()); v_earned numeric; v_done numeric; v_total numeric; v_target numeric; v_needed numeric; v_max numeric; v_letter text;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if not exists(select 1 from public.courses where id=p_course_id and user_id=v_user) then raise exception 'COURSE_NOT_FOUND'; end if;
  select coalesce(sum(weight*(earned_score/max_score)) filter(where earned_score is not null),0),coalesce(sum(weight) filter(where earned_score is not null),0),coalesce(sum(weight),0)
    into v_earned,v_done,v_total from public.grade_components where course_id=p_course_id and user_id=v_user and not is_extra_credit;
  select coalesce(p_target_score,target_score) into v_target from public.grading_schemes where course_id=p_course_id and user_id=v_user and is_active limit 1;
  v_target:=coalesce(v_target,70); v_max:=least(100,v_earned+greatest(0,100-v_done));
  v_needed:=case when 100-v_done<=0 then null else greatest(0,(v_target-v_earned)/(100-v_done)*100) end;
  select key into v_letter from jsonb_each_text(coalesce((select letter_thresholds from public.grading_schemes where course_id=p_course_id and user_id=v_user and is_active limit 1),'{}'::jsonb)) where value::numeric<=case when v_done=0 then 0 else v_earned/v_done*100 end order by value::numeric desc limit 1;
  return jsonb_build_object('weightedEarned',round(v_earned,2),'completedWeight',round(v_done,2),'declaredWeight',round(v_total,2),'currentAverage',case when v_done=0 then null else round(v_earned/v_done*100,2) end,'targetScore',v_target,'neededOnRemaining',case when v_needed is null then null else round(v_needed,2) end,'maximumPossible',round(v_max,2),'estimatedLetter',v_letter,'missingComponents',(select count(*) from public.grade_components where course_id=p_course_id and user_id=v_user and earned_score is null));
end; $$;

create or replace function public.gpa_snapshot()
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare v_user uuid:=(select auth.uid());r record;s numeric;p numeric;credit_sum numeric:=0;credit_points numeric:=0;ects_sum numeric:=0;ects_points numeric:=0;items jsonb:='[]'::jsonb;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  for r in select id,name,credit,ects from public.courses where user_id=v_user and is_active loop
    s:=nullif(public.course_grade_snapshot(r.id)->>'currentAverage','')::numeric;
    if s is not null then
      p:=case when s>=90 then 4 when s>=85 then 3.5 when s>=80 then 3 when s>=75 then 2.5 when s>=70 then 2 when s>=65 then 1.5 when s>=60 then 1 when s>=50 then .5 else 0 end;
      credit_sum:=credit_sum+coalesce(r.credit,0);credit_points:=credit_points+coalesce(r.credit,0)*p;
      ects_sum:=ects_sum+coalesce(r.ects,0);ects_points:=ects_points+coalesce(r.ects,0)*p;
      items:=items||jsonb_build_array(jsonb_build_object('courseId',r.id,'name',r.name,'average',s,'gradePoint',p,'credit',r.credit,'ects',r.ects));
    end if;
  end loop;
  return jsonb_build_object('creditGpa',case when credit_sum=0 then null else round(credit_points/credit_sum,2) end,'ectsGpa',case when ects_sum=0 then null else round(ects_points/ects_sum,2) end,'courses',items);
end;$$;

create or replace function private.refresh_attendance_summary(p_user_id uuid,p_course_id uuid,p_required numeric default 70)
returns void language plpgsql security definer set search_path='' as $$
declare t int; a numeric; x int; e int; pct numeric; allowed int; remaining int; risk text;
begin
  select count(*) filter(where status<>'cancelled'),coalesce(sum(case status when 'present' then 1 when 'late' then .5 else 0 end),0),count(*) filter(where status='absent'),count(*) filter(where status='excused') into t,a,x,e from public.attendance_records where user_id=p_user_id and course_id=p_course_id;
  pct:=case when t=0 then 100 else round(a/t*100,2) end; allowed:=floor(t*(100-p_required)/100); remaining:=allowed-x;
  risk:=case when remaining<0 then 'limit_exceeded' when pct<p_required then 'critical' when remaining<=1 then 'warning' else 'safe' end;
  insert into public.attendance_summaries(user_id,course_id,total_sessions,attended_sessions,absent_sessions,excused_sessions,attendance_percent,required_percent,allowed_absences,remaining_absences,risk_status)
  values(p_user_id,p_course_id,t,a,x,e,pct,p_required,allowed,remaining,risk)
  on conflict(user_id,course_id) do update set total_sessions=excluded.total_sessions,attended_sessions=excluded.attended_sessions,absent_sessions=excluded.absent_sessions,excused_sessions=excluded.excused_sessions,attendance_percent=excluded.attendance_percent,allowed_absences=excluded.allowed_absences,remaining_absences=excluded.remaining_absences,risk_status=excluded.risk_status,last_calculated_at=now();
end; $$;
create or replace function private.attendance_record_refresh() returns trigger language plpgsql security definer set search_path='' as $$
begin perform private.refresh_attendance_summary(coalesce(new.user_id,old.user_id),coalesce(new.course_id,old.course_id)); return coalesce(new,old); end; $$;
create trigger attendance_records_refresh after insert or update or delete on public.attendance_records for each row execute function private.attendance_record_refresh();

alter table public.grading_schemes enable row level security; alter table public.grade_components enable row level security; alter table public.attendance_records enable row level security; alter table public.attendance_summaries enable row level security;
alter table public.grading_schemes force row level security; alter table public.grade_components force row level security; alter table public.attendance_records force row level security; alter table public.attendance_summaries force row level security;
create policy grading_schemes_own on public.grading_schemes for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy grade_components_own on public.grade_components for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy attendance_records_own on public.attendance_records for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy attendance_summaries_select_own on public.attendance_summaries for select to authenticated using((select auth.uid())=user_id);
revoke all on public.grading_schemes,public.grade_components,public.attendance_records,public.attendance_summaries from public,anon,authenticated;
grant select,insert,update,delete on public.grading_schemes,public.grade_components,public.attendance_records to authenticated;
grant select on public.attendance_summaries to authenticated;
grant all on public.grading_schemes,public.grade_components,public.attendance_records,public.attendance_summaries to service_role;
revoke all on function public.course_grade_snapshot(uuid,numeric) from public,anon; grant execute on function public.course_grade_snapshot(uuid,numeric) to authenticated,service_role;
revoke all on function public.gpa_snapshot() from public,anon;grant execute on function public.gpa_snapshot() to authenticated,service_role;
