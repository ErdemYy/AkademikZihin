-- AkademikZihin FAZ 2: academic core schema, Auth provisioning and RLS.

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

create or replace function private.handle_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  timezone text not null default 'Europe/Istanbul',
  locale text not null default 'tr-TR',
  avatar_url text,
  daily_summary_time time,
  evening_summary_time time,
  week_starts_on smallint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_length check (email is null or char_length(email) <= 320),
  constraint profiles_full_name_length check (
    full_name is null or (char_length(btrim(full_name)) between 1 and 100)
  ),
  constraint profiles_timezone_valid check (
    char_length(btrim(timezone)) between 1 and 64
  ),
  constraint profiles_locale_valid check (
    char_length(btrim(locale)) between 2 and 35
  ),
  constraint profiles_avatar_url_length check (
    avatar_url is null or char_length(avatar_url) <= 2048
  ),
  constraint profiles_week_starts_on_range check (week_starts_on between 0 and 6)
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  code text,
  instructor text,
  color text,
  credit numeric(5, 2),
  ects numeric(5, 2),
  difficulty_level smallint not null default 3,
  attendance_limit_type text not null default 'none',
  attendance_limit_value numeric(7, 2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courses_id_user_id_unique unique (id, user_id),
  constraint courses_name_valid check (char_length(btrim(name)) between 1 and 200),
  constraint courses_code_length check (
    code is null or char_length(btrim(code)) between 1 and 40
  ),
  constraint courses_instructor_length check (
    instructor is null or char_length(btrim(instructor)) between 1 and 200
  ),
  constraint courses_color_valid check (
    color is null
    or color ~ '^(#[0-9A-Fa-f]{6}|[a-z][a-z0-9-]{0,31})$'
  ),
  constraint courses_credit_nonnegative check (credit is null or credit >= 0),
  constraint courses_ects_nonnegative check (ects is null or ects >= 0),
  constraint courses_difficulty_range check (difficulty_level between 1 and 5),
  constraint courses_attendance_limit_type_allowed check (
    attendance_limit_type in ('none', 'session_count', 'percentage', 'hours')
  ),
  constraint courses_attendance_limit_value_valid check (
    (attendance_limit_type = 'none' and attendance_limit_value is null)
    or (
      attendance_limit_type <> 'none'
      and attendance_limit_value is not null
      and attendance_limit_value >= 0
      and (attendance_limit_type <> 'percentage' or attendance_limit_value <= 100)
    )
  )
);

create table public.course_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null,
  day_of_week smallint not null,
  start_time time not null,
  end_time time not null,
  location text,
  schedule_type text not null default 'lecture',
  start_date date not null,
  end_date date,
  google_event_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint course_schedules_course_owner_fk
    foreign key (course_id, user_id)
    references public.courses (id, user_id)
    on delete cascade,
  constraint course_schedules_day_range check (day_of_week between 0 and 6),
  constraint course_schedules_time_order check (start_time < end_time),
  constraint course_schedules_date_order check (end_date is null or end_date >= start_date),
  constraint course_schedules_type_allowed check (
    schedule_type in ('lecture', 'laboratory', 'tutorial', 'online', 'other')
  ),
  constraint course_schedules_location_length check (
    location is null or char_length(location) <= 200
  ),
  constraint course_schedules_google_event_id_length check (
    google_event_id is null or char_length(google_event_id) <= 512
  )
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid,
  title text not null,
  description text,
  due_at timestamptz,
  priority text not null default 'medium',
  estimated_minutes integer,
  progress_percent smallint not null default 0,
  status text not null default 'pending',
  submission_url text,
  source_type text not null default 'manual',
  source_reference text,
  calendar_event_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint assignments_course_owner_fk
    foreign key (course_id, user_id)
    references public.courses (id, user_id)
    on delete set null (course_id),
  constraint assignments_title_valid check (char_length(btrim(title)) between 1 and 300),
  constraint assignments_description_length check (
    description is null or char_length(description) <= 10000
  ),
  constraint assignments_priority_allowed check (
    priority in ('low', 'medium', 'high', 'urgent')
  ),
  constraint assignments_estimated_minutes_nonnegative check (
    estimated_minutes is null or estimated_minutes >= 0
  ),
  constraint assignments_progress_range check (progress_percent between 0 and 100),
  constraint assignments_status_allowed check (
    status in ('pending', 'planned', 'in_progress', 'completed', 'overdue', 'cancelled')
  ),
  constraint assignments_source_type_allowed check (
    source_type in ('manual', 'telegram', 'email', 'document', 'ai', 'import')
  ),
  constraint assignments_submission_url_length check (
    submission_url is null or char_length(submission_url) <= 2048
  ),
  constraint assignments_source_reference_length check (
    source_reference is null or char_length(source_reference) <= 512
  ),
  constraint assignments_calendar_event_id_length check (
    calendar_event_id is null or char_length(calendar_event_id) <= 512
  )
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null,
  exam_type text not null,
  title text not null,
  exam_at timestamptz not null,
  location text,
  weight_percent numeric(5, 2),
  target_grade numeric(5, 2),
  preparation_level smallint not null default 0,
  calendar_event_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exams_course_owner_fk
    foreign key (course_id, user_id)
    references public.courses (id, user_id)
    on delete cascade,
  constraint exams_type_allowed check (
    exam_type in (
      'quiz',
      'midterm',
      'final',
      'makeup',
      'laboratory',
      'presentation',
      'project_evaluation',
      'other'
    )
  ),
  constraint exams_title_valid check (char_length(btrim(title)) between 1 and 300),
  constraint exams_location_length check (
    location is null or char_length(location) <= 200
  ),
  constraint exams_weight_range check (
    weight_percent is null or weight_percent between 0 and 100
  ),
  constraint exams_target_grade_range check (
    target_grade is null or target_grade between 0 and 100
  ),
  constraint exams_preparation_range check (preparation_level between 0 and 5),
  constraint exams_calendar_event_id_length check (
    calendar_event_id is null or char_length(calendar_event_id) <= 512
  )
);

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  email_enabled boolean not null default true,
  push_enabled boolean not null default true,
  telegram_enabled boolean not null default false,
  daily_summary_enabled boolean not null default true,
  evening_summary_enabled boolean not null default true,
  assignment_reminders_enabled boolean not null default true,
  exam_reminders_enabled boolean not null default true,
  quiet_hours_start time not null default '23:00',
  quiet_hours_end time not null default '08:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index courses_user_active_idx on public.courses (user_id, is_active);
create index courses_user_name_idx on public.courses (user_id, name);
create index courses_user_code_idx on public.courses (user_id, code);
create unique index courses_user_active_code_unique_idx
  on public.courses (user_id, lower(btrim(code)))
  where is_active and code is not null and btrim(code) <> '';

create index course_schedules_user_day_time_idx
  on public.course_schedules (user_id, day_of_week, start_time);
create index course_schedules_course_idx on public.course_schedules (course_id);
create index course_schedules_user_date_range_idx
  on public.course_schedules (user_id, start_date, end_date);

create index assignments_user_status_idx on public.assignments (user_id, status);
create index assignments_user_due_at_idx on public.assignments (user_id, due_at);
create index assignments_user_course_idx on public.assignments (user_id, course_id);
create index assignments_user_open_due_at_idx
  on public.assignments (user_id, due_at)
  where status not in ('completed', 'cancelled');

create index exams_user_exam_at_idx on public.exams (user_id, exam_at);
create index exams_user_course_idx on public.exams (user_id, course_id);
create index exams_user_type_idx on public.exams (user_id, exam_type);

create or replace function private.handle_assignment_completion()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at = now();
  elsif new.status <> 'completed' then
    new.completed_at = null;
  end if;

  return new;
end;
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  safe_full_name text;
begin
  if jsonb_typeof(new.raw_user_meta_data) = 'object' then
    safe_full_name := nullif(btrim(left(new.raw_user_meta_data ->> 'full_name', 100)), '');
  end if;

  insert into public.profiles (id, email, full_name)
  values (new.id, left(new.email, 320), safe_full_name)
  on conflict (id) do nothing;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create or replace function private.handle_auth_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = left(new.email, 320)
  where id = new.id;

  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.handle_updated_at();

create trigger courses_set_updated_at
before update on public.courses
for each row execute function private.handle_updated_at();

create trigger course_schedules_set_updated_at
before update on public.course_schedules
for each row execute function private.handle_updated_at();

create trigger assignments_set_updated_at
before update on public.assignments
for each row execute function private.handle_updated_at();

create trigger assignments_set_completed_at
before insert or update of status, completed_at on public.assignments
for each row execute function private.handle_assignment_completion();

create trigger exams_set_updated_at
before update on public.exams
for each row execute function private.handle_updated_at();

create trigger notification_preferences_set_updated_at
before update on public.notification_preferences
for each row execute function private.handle_updated_at();

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

create trigger on_auth_user_email_updated
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function private.handle_auth_user_email_updated();

revoke all on function private.handle_updated_at() from public, anon, authenticated;
revoke all on function private.handle_assignment_completion() from public, anon, authenticated;
revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function private.handle_auth_user_email_updated() from public, anon, authenticated;

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.course_schedules enable row level security;
alter table public.assignments enable row level security;
alter table public.exams enable row level security;
alter table public.notification_preferences enable row level security;

alter table public.profiles force row level security;
alter table public.courses force row level security;
alter table public.course_schedules force row level security;
alter table public.assignments force row level security;
alter table public.exams force row level security;
alter table public.notification_preferences force row level security;

create policy profiles_select_own
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

create policy profiles_update_own
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy courses_select_own
on public.courses
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy courses_insert_own
on public.courses
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy courses_update_own
on public.courses
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy courses_delete_own
on public.courses
for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy course_schedules_select_own
on public.course_schedules
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy course_schedules_insert_own
on public.course_schedules
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy course_schedules_update_own
on public.course_schedules
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy course_schedules_delete_own
on public.course_schedules
for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy assignments_select_own
on public.assignments
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy assignments_insert_own
on public.assignments
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy assignments_update_own
on public.assignments
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy assignments_delete_own
on public.assignments
for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy exams_select_own
on public.exams
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy exams_insert_own
on public.exams
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy exams_update_own
on public.exams
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy exams_delete_own
on public.exams
for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy notification_preferences_select_own
on public.notification_preferences
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy notification_preferences_update_own
on public.notification_preferences
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.courses from anon, authenticated;
revoke all on table public.course_schedules from anon, authenticated;
revoke all on table public.assignments from anon, authenticated;
revoke all on table public.exams from anon, authenticated;
revoke all on table public.notification_preferences from anon, authenticated;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.courses to authenticated;
grant select, insert, update, delete on table public.course_schedules to authenticated;
grant select, insert, update, delete on table public.assignments to authenticated;
grant select, insert, update, delete on table public.exams to authenticated;
grant select, update on table public.notification_preferences to authenticated;

grant all on table public.profiles to service_role;
grant all on table public.courses to service_role;
grant all on table public.course_schedules to service_role;
grant all on table public.assignments to service_role;
grant all on table public.exams to service_role;
grant all on table public.notification_preferences to service_role;
