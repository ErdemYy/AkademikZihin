-- FAZ 6A: secure Google OAuth metadata, token vault and transactional calendar outbox.

create table public.calendar_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null default 'google',
  status text not null default 'pending',
  provider_account_id text,
  provider_account_email text,
  calendar_id text,
  calendar_name text,
  calendar_timezone text,
  granted_scopes text[] not null default '{}'::text[],
  connected_at timestamptz,
  last_token_refresh_at timestamptz,
  last_successful_sync_at timestamptz,
  last_sync_error_code text,
  last_sync_error_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_connections_id_user_unique unique (id, user_id),
  constraint calendar_connections_provider_google check (provider = 'google'),
  constraint calendar_connections_status_allowed check (
    status in ('pending', 'active', 'reauthorization_required', 'revoked', 'error')
  ),
  constraint calendar_connections_calendar_metadata check (
    status <> 'active'
    or (
      calendar_id is not null
      and calendar_name is not null
      and calendar_timezone is not null
      and 'https://www.googleapis.com/auth/calendar.app.created' = any (granted_scopes)
    )
  ),
  constraint calendar_connections_text_lengths check (
    (provider_account_id is null or char_length(provider_account_id) <= 320)
    and (provider_account_email is null or char_length(provider_account_email) <= 320)
    and (calendar_id is null or char_length(calendar_id) <= 1024)
    and (calendar_name is null or char_length(calendar_name) <= 200)
    and (calendar_timezone is null or char_length(calendar_timezone) <= 64)
    and (last_sync_error_code is null or char_length(last_sync_error_code) <= 100)
  )
);

create unique index calendar_connections_one_live_google_per_user
  on public.calendar_connections (user_id, provider)
  where status in ('pending', 'active', 'reauthorization_required', 'error');

create table private.calendar_connection_secrets (
  connection_id uuid primary key references public.calendar_connections (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  access_token_encrypted jsonb,
  refresh_token_encrypted jsonb not null,
  access_token_expires_at timestamptz,
  token_key_version integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_connection_secrets_owner_fk
    foreign key (connection_id, user_id)
    references public.calendar_connections (id, user_id)
    on delete cascade,
  constraint calendar_connection_secrets_key_version_positive check (token_key_version > 0),
  constraint calendar_connection_secrets_envelopes check (
    jsonb_typeof(refresh_token_encrypted) = 'object'
    and (access_token_encrypted is null or jsonb_typeof(access_token_encrypted) = 'object')
  )
);

create table public.calendar_oauth_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null default 'google',
  state_hash text not null unique,
  code_verifier_encrypted jsonb not null,
  redirect_path text,
  status text not null default 'issued',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_oauth_states_provider_google check (provider = 'google'),
  constraint calendar_oauth_states_hash_sha256 check (state_hash ~ '^[a-f0-9]{64}$'),
  constraint calendar_oauth_states_status_allowed check (
    status in ('issued', 'consumed', 'expired', 'revoked')
  ),
  constraint calendar_oauth_states_expiry_window check (
    expires_at > created_at and expires_at <= created_at + interval '10 minutes'
  ),
  constraint calendar_oauth_states_redirect_internal check (
    redirect_path is null
    or (
      char_length(redirect_path) <= 512
      and redirect_path ~ '^/[A-Za-z0-9/_?=&.-]*$'
    )
  ),
  constraint calendar_oauth_states_consumed_consistent check (
    (status = 'consumed' and consumed_at is not null)
    or (status <> 'consumed' and consumed_at is null)
  )
);

create index calendar_oauth_states_cleanup_idx
  on public.calendar_oauth_states (expires_at)
  where status = 'issued';

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  calendar_connection_id uuid not null,
  entity_type text not null,
  entity_id uuid not null,
  provider text not null default 'google',
  provider_calendar_id text not null,
  provider_event_id text not null,
  provider_ical_uid text,
  provider_etag text,
  provider_html_link text,
  event_hash text not null,
  sync_direction text not null default 'outbound',
  sync_status text not null default 'pending',
  last_synced_at timestamptz,
  last_local_modified_at timestamptz,
  last_provider_modified_at timestamptz,
  deleted_at timestamptz,
  error_code text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_connection_owner_fk
    foreign key (calendar_connection_id, user_id)
    references public.calendar_connections (id, user_id)
    on delete cascade,
  constraint calendar_events_entity_unique unique (user_id, entity_type, entity_id),
  constraint calendar_events_provider_unique unique (provider_calendar_id, provider_event_id),
  constraint calendar_events_entity_type_allowed check (
    entity_type in ('course_schedule', 'assignment', 'exam')
  ),
  constraint calendar_events_provider_google check (provider = 'google'),
  constraint calendar_events_direction_outbound check (sync_direction = 'outbound'),
  constraint calendar_events_status_allowed check (
    sync_status in ('pending', 'synced', 'failed', 'conflict', 'deleted')
  ),
  constraint calendar_events_hash_sha256 check (event_hash ~ '^[a-f0-9]{64}$'),
  constraint calendar_events_lengths check (
    char_length(provider_calendar_id) between 1 and 1024
    and char_length(provider_event_id) between 5 and 1024
    and (provider_ical_uid is null or char_length(provider_ical_uid) <= 1024)
    and (provider_etag is null or char_length(provider_etag) <= 1024)
    and (provider_html_link is null or char_length(provider_html_link) <= 2048)
    and (error_code is null or char_length(error_code) <= 100)
    and (error_message is null or char_length(error_message) <= 500)
  )
);

create table public.calendar_sync_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  calendar_connection_id uuid not null,
  entity_type text not null,
  entity_id uuid not null,
  operation text not null,
  status text not null default 'pending',
  payload_hash text not null,
  attempt_count integer not null default 0,
  max_attempts integer not null default 5,
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  started_at timestamptz,
  completed_at timestamptz,
  last_error_code text,
  last_error_message text,
  idempotency_key text not null unique,
  superseded_by uuid references public.calendar_sync_jobs (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_sync_jobs_connection_owner_fk
    foreign key (calendar_connection_id, user_id)
    references public.calendar_connections (id, user_id)
    on delete cascade,
  constraint calendar_sync_jobs_entity_type_allowed check (
    entity_type in ('course_schedule', 'assignment', 'exam')
  ),
  constraint calendar_sync_jobs_operation_allowed check (operation in ('upsert', 'delete')),
  constraint calendar_sync_jobs_status_allowed check (
    status in ('pending', 'processing', 'succeeded', 'failed', 'retry_wait', 'conflict', 'cancelled')
  ),
  constraint calendar_sync_jobs_hash_sha256 check (payload_hash ~ '^[a-f0-9]{64}$'),
  constraint calendar_sync_jobs_attempts_valid check (
    attempt_count between 0 and max_attempts and max_attempts between 1 and 20
  ),
  constraint calendar_sync_jobs_lock_consistent check (
    (status = 'processing' and locked_at is not null and locked_by is not null and started_at is not null)
    or status <> 'processing'
  ),
  constraint calendar_sync_jobs_lengths check (
    char_length(idempotency_key) between 1 and 200
    and (locked_by is null or char_length(locked_by) <= 100)
    and (last_error_code is null or char_length(last_error_code) <= 100)
    and (last_error_message is null or char_length(last_error_message) <= 500)
  )
);

create index calendar_sync_jobs_dispatch_idx
  on public.calendar_sync_jobs (available_at, created_at)
  where status in ('pending', 'retry_wait');
create index calendar_sync_jobs_entity_idx
  on public.calendar_sync_jobs (user_id, entity_type, entity_id, created_at desc);
create unique index calendar_sync_jobs_one_actionable_entity
  on public.calendar_sync_jobs (calendar_connection_id, entity_type, entity_id)
  where status in ('pending', 'retry_wait');

create trigger calendar_connections_set_updated_at
before update on public.calendar_connections
for each row execute function private.handle_updated_at();
create trigger calendar_connection_secrets_set_updated_at
before update on private.calendar_connection_secrets
for each row execute function private.handle_updated_at();
create trigger calendar_oauth_states_set_updated_at
before update on public.calendar_oauth_states
for each row execute function private.handle_updated_at();
create trigger calendar_events_set_updated_at
before update on public.calendar_events
for each row execute function private.handle_updated_at();
create trigger calendar_sync_jobs_set_updated_at
before update on public.calendar_sync_jobs
for each row execute function private.handle_updated_at();

create or replace function private.calendar_entity_owned(
  p_user_id uuid,
  p_entity_type text,
  p_entity_id uuid
) returns boolean
language sql
security invoker
set search_path = ''
stable
as $$
  select case p_entity_type
    when 'course_schedule' then exists (
      select 1 from public.course_schedules where id = p_entity_id and user_id = p_user_id
    )
    when 'assignment' then exists (
      select 1 from public.assignments where id = p_entity_id and user_id = p_user_id
    )
    when 'exam' then exists (
      select 1 from public.exams where id = p_entity_id and user_id = p_user_id
    )
    else false
  end;
$$;

create or replace function private.validate_calendar_entity_owner()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_table_name = 'calendar_sync_jobs' then
    if new.operation = 'delete' then return new; end if;
  end if;
  if not private.calendar_entity_owned(new.user_id, new.entity_type, new.entity_id) then
    raise exception 'CALENDAR_ENTITY_OWNER_MISMATCH' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger calendar_events_validate_owner
before insert or update of user_id, entity_type, entity_id on public.calendar_events
for each row execute function private.validate_calendar_entity_owner();
create trigger calendar_sync_jobs_validate_owner
before insert or update of user_id, entity_type, entity_id, operation on public.calendar_sync_jobs
for each row execute function private.validate_calendar_entity_owner();

create or replace function private.enqueue_calendar_sync(
  p_user_id uuid,
  p_entity_type text,
  p_entity_id uuid,
  p_operation text,
  p_payload jsonb
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_connection_id uuid;
  v_payload_hash text := encode(extensions.digest(coalesce(p_payload, '{}'::jsonb)::text, 'sha256'), 'hex');
  v_job_id uuid;
  v_idempotency_key text;
begin
  select id into v_connection_id
  from public.calendar_connections
  where user_id = p_user_id and provider = 'google' and status = 'active'
  order by connected_at desc nulls last
  limit 1;
  if v_connection_id is null then return null; end if;

  v_idempotency_key := concat('calendar:', p_operation, ':', p_entity_type, ':', p_entity_id, ':', v_payload_hash);

  update public.calendar_sync_jobs
  set status = 'cancelled', completed_at = now(), last_error_code = 'SUPERSEDED'
  where calendar_connection_id = v_connection_id
    and entity_type = p_entity_type
    and entity_id = p_entity_id
    and status in ('pending', 'retry_wait');

  insert into public.calendar_sync_jobs (
    user_id, calendar_connection_id, entity_type, entity_id,
    operation, payload_hash, idempotency_key
  ) values (
    p_user_id, v_connection_id, p_entity_type, p_entity_id,
    p_operation, v_payload_hash, left(v_idempotency_key, 200)
  )
  on conflict (idempotency_key) do update
    set available_at = least(public.calendar_sync_jobs.available_at, now())
  returning id into v_job_id;
  return v_job_id;
end;
$$;

create or replace function private.calendar_outbox_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity_type text := case tg_table_name
    when 'course_schedules' then 'course_schedule'
    when 'assignments' then 'assignment'
    when 'exams' then 'exam'
  end;
  v_operation text := 'upsert';
  v_row jsonb;
begin
  if tg_op = 'DELETE' then
    perform private.enqueue_calendar_sync(old.user_id, v_entity_type, old.id, 'delete', jsonb_build_object('deleted', true, 'id', old.id));
    return old;
  end if;

  v_row := to_jsonb(new) - 'google_event_id' - 'calendar_event_id';
  if tg_table_name = 'assignments' then
    if new.due_at is null or new.status = 'cancelled' then
      if exists (
        select 1 from public.calendar_events
        where user_id = new.user_id and entity_type = v_entity_type and entity_id = new.id
          and sync_status <> 'deleted'
      ) then v_operation := 'delete'; else return new; end if;
    end if;
  end if;
  perform private.enqueue_calendar_sync(new.user_id, v_entity_type, new.id, v_operation, v_row);
  return new;
end;
$$;

create trigger course_schedules_calendar_outbox
after insert or update or delete on public.course_schedules
for each row execute function private.calendar_outbox_trigger();
create trigger assignments_calendar_outbox
after insert or update or delete on public.assignments
for each row execute function private.calendar_outbox_trigger();
create trigger exams_calendar_outbox
after insert or update or delete on public.exams
for each row execute function private.calendar_outbox_trigger();

create or replace function public.issue_calendar_oauth_state(
  p_state_hash text,
  p_code_verifier_encrypted jsonb,
  p_redirect_path text,
  p_expires_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_state_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_STATE_HASH'; end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '10 minutes' then
    raise exception 'INVALID_STATE_EXPIRY';
  end if;
  update public.calendar_oauth_states set status = 'revoked'
  where user_id = (select auth.uid()) and status = 'issued';
  insert into public.calendar_oauth_states (
    user_id, state_hash, code_verifier_encrypted, redirect_path, expires_at
  ) values (
    (select auth.uid()), p_state_hash, p_code_verifier_encrypted, p_redirect_path, p_expires_at
  ) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.consume_calendar_oauth_state(
  p_state_hash text,
  p_user_id uuid
) returns public.calendar_oauth_states
language plpgsql
security definer
set search_path = ''
as $$
declare v_state public.calendar_oauth_states;
begin
  select * into v_state from public.calendar_oauth_states
  where state_hash = p_state_hash and user_id = p_user_id
  for update;
  if not found then raise exception 'OAUTH_STATE_INVALID'; end if;
  if v_state.status <> 'issued' then raise exception 'OAUTH_STATE_REUSED'; end if;
  if v_state.expires_at <= now() then
    update public.calendar_oauth_states set status = 'expired' where id = v_state.id;
    raise exception 'OAUTH_STATE_EXPIRED';
  end if;
  update public.calendar_oauth_states
  set status = 'consumed', consumed_at = now(), code_verifier_encrypted = '{}'::jsonb
  where id = v_state.id;
  return v_state;
end;
$$;

create or replace function public.store_google_calendar_connection(
  p_user_id uuid,
  p_provider_account_id text,
  p_provider_account_email text,
  p_calendar_id text,
  p_calendar_name text,
  p_calendar_timezone text,
  p_granted_scopes text[],
  p_access_token_encrypted jsonb,
  p_refresh_token_encrypted jsonb,
  p_access_token_expires_at timestamptz,
  p_token_key_version integer
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_connection public.calendar_connections; v_existing_refresh jsonb;
begin
  if not ('https://www.googleapis.com/auth/calendar.app.created' = any (p_granted_scopes)) then
    raise exception 'GOOGLE_CALENDAR_SCOPE_MISSING';
  end if;
  select * into v_connection from public.calendar_connections
  where user_id = p_user_id and provider = 'google'
    and status in ('pending', 'active', 'reauthorization_required', 'error')
  order by created_at desc limit 1 for update;
  if not found then
    insert into public.calendar_connections (
      user_id, status, provider_account_id, provider_account_email, calendar_id,
      calendar_name, calendar_timezone, granted_scopes, connected_at
    ) values (
      p_user_id, 'active', nullif(left(p_provider_account_id, 320), ''),
      nullif(left(p_provider_account_email, 320), ''), left(p_calendar_id, 1024),
      left(p_calendar_name, 200), left(p_calendar_timezone, 64), p_granted_scopes, now()
    ) returning * into v_connection;
  else
    update public.calendar_connections set
      status = 'active', provider_account_id = nullif(left(p_provider_account_id, 320), ''),
      provider_account_email = nullif(left(p_provider_account_email, 320), ''),
      calendar_id = left(p_calendar_id, 1024), calendar_name = left(p_calendar_name, 200),
      calendar_timezone = left(p_calendar_timezone, 64), granted_scopes = p_granted_scopes,
      connected_at = coalesce(connected_at, now()), revoked_at = null,
      last_sync_error_code = null, last_sync_error_at = null
    where id = v_connection.id returning * into v_connection;
  end if;
  select refresh_token_encrypted into v_existing_refresh
  from private.calendar_connection_secrets where connection_id = v_connection.id;
  if p_refresh_token_encrypted is null and v_existing_refresh is null then
    raise exception 'GOOGLE_REFRESH_TOKEN_MISSING';
  end if;
  insert into private.calendar_connection_secrets (
    connection_id, user_id, access_token_encrypted, refresh_token_encrypted,
    access_token_expires_at, token_key_version
  ) values (
    v_connection.id, p_user_id, p_access_token_encrypted,
    coalesce(p_refresh_token_encrypted, v_existing_refresh), p_access_token_expires_at,
    p_token_key_version
  ) on conflict (connection_id) do update set
    access_token_encrypted = excluded.access_token_encrypted,
    refresh_token_encrypted = coalesce(p_refresh_token_encrypted, private.calendar_connection_secrets.refresh_token_encrypted),
    access_token_expires_at = excluded.access_token_expires_at,
    token_key_version = excluded.token_key_version;
  return v_connection.id;
end;
$$;

create or replace function public.prepare_google_calendar_connection(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_connection_id uuid;
begin
  select id into v_connection_id from public.calendar_connections
  where user_id = p_user_id and provider = 'google'
    and status in ('pending', 'active', 'reauthorization_required', 'error')
  order by created_at desc limit 1 for update;
  if v_connection_id is null then
    insert into public.calendar_connections (user_id, status)
    values (p_user_id, 'pending') returning id into v_connection_id;
  end if;
  return v_connection_id;
end;
$$;

create or replace function public.save_google_calendar_secret(
  p_connection_id uuid,
  p_user_id uuid,
  p_access_token_encrypted jsonb,
  p_refresh_token_encrypted jsonb,
  p_access_token_expires_at timestamptz,
  p_token_key_version integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_existing_refresh jsonb;
begin
  if not exists (
    select 1 from public.calendar_connections where id = p_connection_id and user_id = p_user_id
  ) then raise exception 'CALENDAR_CONNECTION_OWNER_MISMATCH'; end if;
  select refresh_token_encrypted into v_existing_refresh
  from private.calendar_connection_secrets where connection_id = p_connection_id;
  if p_refresh_token_encrypted is null and v_existing_refresh is null then
    raise exception 'GOOGLE_REFRESH_TOKEN_MISSING';
  end if;
  insert into private.calendar_connection_secrets (
    connection_id, user_id, access_token_encrypted, refresh_token_encrypted,
    access_token_expires_at, token_key_version
  ) values (
    p_connection_id, p_user_id, p_access_token_encrypted,
    coalesce(p_refresh_token_encrypted, v_existing_refresh), p_access_token_expires_at,
    p_token_key_version
  ) on conflict (connection_id) do update set
    access_token_encrypted = excluded.access_token_encrypted,
    refresh_token_encrypted = coalesce(p_refresh_token_encrypted, private.calendar_connection_secrets.refresh_token_encrypted),
    access_token_expires_at = excluded.access_token_expires_at,
    token_key_version = excluded.token_key_version;
  return true;
end;
$$;

create or replace function public.activate_google_calendar_connection(
  p_connection_id uuid,
  p_user_id uuid,
  p_calendar_id text,
  p_calendar_name text,
  p_calendar_timezone text,
  p_granted_scopes text[]
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not ('https://www.googleapis.com/auth/calendar.app.created' = any (p_granted_scopes)) then
    raise exception 'GOOGLE_CALENDAR_SCOPE_MISSING';
  end if;
  update public.calendar_connections set status = 'active', calendar_id = left(p_calendar_id, 1024),
    calendar_name = left(p_calendar_name, 200), calendar_timezone = left(p_calendar_timezone, 64),
    granted_scopes = p_granted_scopes, connected_at = coalesce(connected_at, now()),
    revoked_at = null, last_sync_error_code = null, last_sync_error_at = null
  where id = p_connection_id and user_id = p_user_id
    and exists (select 1 from private.calendar_connection_secrets where connection_id = p_connection_id);
  return found;
end;
$$;

create or replace function public.get_google_calendar_secret(p_connection_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
stable
as $$
  select jsonb_build_object(
    'connectionId', s.connection_id,
    'userId', s.user_id,
    'accessTokenEncrypted', s.access_token_encrypted,
    'refreshTokenEncrypted', s.refresh_token_encrypted,
    'accessTokenExpiresAt', s.access_token_expires_at,
    'tokenKeyVersion', s.token_key_version
  ) from private.calendar_connection_secrets s where s.connection_id = p_connection_id;
$$;

create or replace function public.update_google_calendar_tokens(
  p_connection_id uuid,
  p_access_token_encrypted jsonb,
  p_refresh_token_encrypted jsonb,
  p_access_token_expires_at timestamptz,
  p_token_key_version integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.calendar_connection_secrets set
    access_token_encrypted = p_access_token_encrypted,
    refresh_token_encrypted = coalesce(p_refresh_token_encrypted, refresh_token_encrypted),
    access_token_expires_at = p_access_token_expires_at,
    token_key_version = p_token_key_version
  where connection_id = p_connection_id;
  if found then
    update public.calendar_connections set last_token_refresh_at = now()
    where id = p_connection_id;
  end if;
  return found;
end;
$$;

create or replace function public.complete_calendar_sync_job(
  p_job_id uuid,
  p_worker_id text,
  p_provider_calendar_id text,
  p_provider_event_id text,
  p_provider_ical_uid text,
  p_provider_etag text,
  p_provider_html_link text,
  p_event_hash text,
  p_provider_modified_at timestamptz,
  p_deleted boolean default false
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_job public.calendar_sync_jobs;
begin
  select * into v_job from public.calendar_sync_jobs
  where id = p_job_id and status = 'processing' and locked_by = p_worker_id for update;
  if not found then return false; end if;
  if p_deleted then
    update public.calendar_events set sync_status = 'deleted', deleted_at = now(),
      last_synced_at = now(), error_code = null, error_message = null
    where user_id = v_job.user_id and entity_type = v_job.entity_type and entity_id = v_job.entity_id;
  else
    insert into public.calendar_events (
      user_id, calendar_connection_id, entity_type, entity_id, provider_calendar_id,
      provider_event_id, provider_ical_uid, provider_etag, provider_html_link,
      event_hash, sync_status, last_synced_at, last_local_modified_at,
      last_provider_modified_at, deleted_at, error_code, error_message
    ) values (
      v_job.user_id, v_job.calendar_connection_id, v_job.entity_type, v_job.entity_id,
      p_provider_calendar_id, p_provider_event_id, p_provider_ical_uid, p_provider_etag,
      p_provider_html_link, p_event_hash, 'synced', now(), now(), p_provider_modified_at,
      null, null, null
    ) on conflict (user_id, entity_type, entity_id) do update set
      calendar_connection_id = excluded.calendar_connection_id,
      provider_calendar_id = excluded.provider_calendar_id,
      provider_event_id = excluded.provider_event_id,
      provider_ical_uid = excluded.provider_ical_uid,
      provider_etag = excluded.provider_etag,
      provider_html_link = excluded.provider_html_link,
      event_hash = excluded.event_hash,
      sync_status = 'synced', last_synced_at = now(), last_local_modified_at = now(),
      last_provider_modified_at = excluded.last_provider_modified_at,
      deleted_at = null, error_code = null, error_message = null;
  end if;
  update public.calendar_sync_jobs set status = 'succeeded', completed_at = now(),
    locked_at = null, locked_by = null, last_error_code = null, last_error_message = null
  where id = v_job.id;
  update public.calendar_connections set last_successful_sync_at = now(),
    last_sync_error_code = null, last_sync_error_at = null
  where id = v_job.calendar_connection_id;
  return true;
end;
$$;

create or replace function public.fail_calendar_sync_job(
  p_job_id uuid,
  p_worker_id text,
  p_status text,
  p_error_code text,
  p_error_message text,
  p_available_at timestamptz default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_job public.calendar_sync_jobs;
begin
  if p_status not in ('failed', 'retry_wait', 'conflict') then raise exception 'INVALID_CALENDAR_JOB_FAILURE_STATUS'; end if;
  select * into v_job from public.calendar_sync_jobs
  where id = p_job_id and status = 'processing' and locked_by = p_worker_id for update;
  if not found then return false; end if;
  update public.calendar_sync_jobs set status = p_status,
    available_at = case when p_status = 'retry_wait' then coalesce(p_available_at, now() + interval '1 minute') else available_at end,
    completed_at = case when p_status = 'retry_wait' then null else now() end,
    locked_at = null, locked_by = null,
    last_error_code = left(p_error_code, 100), last_error_message = left(p_error_message, 500)
  where id = v_job.id;
  update public.calendar_events set sync_status = case when p_status = 'conflict' then 'conflict' else 'failed' end,
    error_code = left(p_error_code, 100), error_message = left(p_error_message, 500)
  where user_id = v_job.user_id and entity_type = v_job.entity_type and entity_id = v_job.entity_id;
  update public.calendar_connections set last_sync_error_code = left(p_error_code, 100), last_sync_error_at = now(),
    status = case when p_error_code = 'GOOGLE_REAUTHORIZATION_REQUIRED' then 'reauthorization_required' else status end
  where id = v_job.calendar_connection_id;
  return true;
end;
$$;

create or replace function public.claim_calendar_sync_job(
  p_job_id uuid,
  p_worker_id text,
  p_lock_timeout_seconds integer default 300
) returns public.calendar_sync_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare v_job public.calendar_sync_jobs;
begin
  if p_worker_id is null or char_length(p_worker_id) not between 1 and 100 then
    raise exception 'INVALID_WORKER_ID';
  end if;
  select * into v_job from public.calendar_sync_jobs
  where id = p_job_id
    and (
      (status in ('pending', 'retry_wait') and available_at <= now())
      or (status = 'processing' and locked_at < now() - make_interval(secs => p_lock_timeout_seconds))
    )
  for update skip locked;
  if not found then raise exception 'CALENDAR_JOB_NOT_CLAIMABLE'; end if;
  update public.calendar_sync_jobs
  set status = 'processing', locked_at = now(), locked_by = p_worker_id,
      started_at = now(), completed_at = null, attempt_count = attempt_count + 1
  where id = v_job.id
  returning * into v_job;
  return v_job;
end;
$$;

create or replace function public.claim_calendar_sync_jobs(
  p_worker_id text,
  p_batch_size integer default 10,
  p_lock_timeout_seconds integer default 300
) returns setof public.calendar_sync_jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_batch_size not between 1 and 50 then raise exception 'INVALID_BATCH_SIZE'; end if;
  return query
  with candidates as (
    select id from public.calendar_sync_jobs
    where (
      (status in ('pending', 'retry_wait') and available_at <= now())
      or (status = 'processing' and locked_at < now() - make_interval(secs => p_lock_timeout_seconds))
    )
    order by available_at, created_at
    for update skip locked
    limit p_batch_size
  )
  update public.calendar_sync_jobs j
  set status = 'processing', locked_at = now(), locked_by = p_worker_id,
      started_at = now(), completed_at = null, attempt_count = j.attempt_count + 1
  from candidates c where j.id = c.id
  returning j.*;
end;
$$;

create or replace function public.retry_calendar_entity(
  p_entity_type text,
  p_entity_id uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_payload jsonb; v_job_id uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if not private.calendar_entity_owned(v_user_id, p_entity_type, p_entity_id) then
    raise exception 'CALENDAR_ENTITY_NOT_FOUND';
  end if;
  v_payload := jsonb_build_object('manualRetry', true, 'entityId', p_entity_id, 'requestedAt', now());
  v_job_id := private.enqueue_calendar_sync(v_user_id, p_entity_type, p_entity_id, 'upsert', v_payload);
  if v_job_id is null then raise exception 'CALENDAR_CONNECTION_NOT_ACTIVE'; end if;
  return v_job_id;
end;
$$;

create or replace function public.retry_calendar_sync_job(p_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  update public.calendar_sync_jobs
  set status = 'pending', available_at = now(), locked_at = null, locked_by = null,
      started_at = null, completed_at = null, last_error_code = null, last_error_message = null
  where id = p_job_id and user_id = (select auth.uid())
    and status in ('failed', 'conflict', 'retry_wait') and attempt_count < max_attempts;
  return found;
end;
$$;

create or replace function public.revoke_google_calendar_connection(p_connection_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_count integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  delete from private.calendar_connection_secrets
  where connection_id = p_connection_id and user_id = v_user_id;
  update public.calendar_connections
  set status = 'revoked', revoked_at = now(), last_sync_error_code = null,
      provider_account_id = null, provider_account_email = null
  where id = p_connection_id and user_id = v_user_id and status <> 'revoked';
  get diagnostics v_count = row_count;
  update public.calendar_sync_jobs
  set status = 'cancelled', completed_at = now(), locked_at = null, locked_by = null
  where calendar_connection_id = p_connection_id and user_id = v_user_id
    and status in ('pending', 'processing', 'retry_wait');
  update public.calendar_events
  set sync_status = case when sync_status = 'deleted' then 'deleted' else 'failed' end,
      error_code = case when sync_status = 'deleted' then error_code else 'CONNECTION_REVOKED' end
  where calendar_connection_id = p_connection_id and user_id = v_user_id;
  insert into public.workflow_logs (
    user_id, workflow_name, workflow_version, execution_id, idempotency_key,
    status, started_at, finished_at, duration_ms, last_node, metadata_json
  ) values (
    v_user_id, 'CALENDAR_CONNECTION_REVOKE', '1.0.0', gen_random_uuid()::text,
    concat('calendar-revoke:', p_connection_id), 'succeeded', now(), now(), 0,
    'revoke_google_calendar_connection', jsonb_build_object('connectionId', p_connection_id)
  );
  return v_count > 0;
end;
$$;

alter table public.calendar_connections enable row level security;
alter table public.calendar_oauth_states enable row level security;
alter table public.calendar_events enable row level security;
alter table public.calendar_sync_jobs enable row level security;
alter table public.calendar_connections force row level security;
alter table public.calendar_oauth_states force row level security;
alter table public.calendar_events force row level security;
alter table public.calendar_sync_jobs force row level security;

create policy calendar_connections_select_own on public.calendar_connections
for select to authenticated using ((select auth.uid()) = user_id);
create policy calendar_events_select_own on public.calendar_events
for select to authenticated using ((select auth.uid()) = user_id);
create policy calendar_sync_jobs_select_own on public.calendar_sync_jobs
for select to authenticated using ((select auth.uid()) = user_id);

revoke all on table public.calendar_connections from public, anon, authenticated;
revoke all on table public.calendar_oauth_states from public, anon, authenticated;
revoke all on table public.calendar_events from public, anon, authenticated;
revoke all on table public.calendar_sync_jobs from public, anon, authenticated;
revoke all on table private.calendar_connection_secrets from public, anon, authenticated;
grant select on table public.calendar_connections, public.calendar_events, public.calendar_sync_jobs to authenticated;
grant all on table public.calendar_connections, public.calendar_oauth_states,
  public.calendar_events, public.calendar_sync_jobs to service_role;
grant all on table private.calendar_connection_secrets to service_role;

revoke all on function public.issue_calendar_oauth_state(text, jsonb, text, timestamptz) from public, anon;
revoke all on function public.consume_calendar_oauth_state(text, uuid) from public, anon, authenticated;
revoke all on function public.store_google_calendar_connection(uuid, text, text, text, text, text, text[], jsonb, jsonb, timestamptz, integer) from public, anon, authenticated;
revoke all on function public.prepare_google_calendar_connection(uuid) from public, anon, authenticated;
revoke all on function public.save_google_calendar_secret(uuid, uuid, jsonb, jsonb, timestamptz, integer) from public, anon, authenticated;
revoke all on function public.activate_google_calendar_connection(uuid, uuid, text, text, text, text[]) from public, anon, authenticated;
revoke all on function public.get_google_calendar_secret(uuid) from public, anon, authenticated;
revoke all on function public.update_google_calendar_tokens(uuid, jsonb, jsonb, timestamptz, integer) from public, anon, authenticated;
revoke all on function public.claim_calendar_sync_job(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.claim_calendar_sync_jobs(text, integer, integer) from public, anon, authenticated;
revoke all on function public.complete_calendar_sync_job(uuid, text, text, text, text, text, text, text, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.fail_calendar_sync_job(uuid, text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.retry_calendar_entity(text, uuid) from public, anon;
revoke all on function public.retry_calendar_sync_job(uuid) from public, anon;
revoke all on function public.revoke_google_calendar_connection(uuid) from public, anon;
grant execute on function public.issue_calendar_oauth_state(text, jsonb, text, timestamptz),
  public.retry_calendar_entity(text, uuid),
  public.retry_calendar_sync_job(uuid),
  public.revoke_google_calendar_connection(uuid) to authenticated;
grant execute on function public.consume_calendar_oauth_state(text, uuid),
  public.store_google_calendar_connection(uuid, text, text, text, text, text, text[], jsonb, jsonb, timestamptz, integer),
  public.prepare_google_calendar_connection(uuid),
  public.save_google_calendar_secret(uuid, uuid, jsonb, jsonb, timestamptz, integer),
  public.activate_google_calendar_connection(uuid, uuid, text, text, text, text[]),
  public.get_google_calendar_secret(uuid),
  public.update_google_calendar_tokens(uuid, jsonb, jsonb, timestamptz, integer),
  public.claim_calendar_sync_job(uuid, text, integer),
  public.claim_calendar_sync_jobs(text, integer, integer),
  public.complete_calendar_sync_job(uuid, text, text, text, text, text, text, text, timestamptz, boolean),
  public.fail_calendar_sync_job(uuid, text, text, text, text, timestamptz) to service_role;
