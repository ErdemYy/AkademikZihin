-- FAZ 6B: bidirectional Google Calendar synchronization, conflicts, watch channels and
-- privacy-preserving FreeBusy cache. Raw Google event bodies and channel tokens are never stored.

alter table public.calendar_oauth_states
  add column purpose text not null default 'base'
  constraint calendar_oauth_states_purpose_allowed check (purpose in ('base', 'availability'));

alter table public.calendar_events
  drop constraint calendar_events_direction_outbound,
  add column last_sync_origin text not null default 'outbound',
  add column last_local_hash text,
  add column last_remote_hash text,
  add column base_hash text,
  add column sync_suppressed_until timestamptz,
  add column detached_at timestamptz,
  add constraint calendar_events_direction_allowed
    check (sync_direction in ('outbound', 'bidirectional')),
  add constraint calendar_events_origin_allowed
    check (last_sync_origin in ('outbound', 'inbound', 'conflict_resolution')),
  add constraint calendar_events_version_hashes check (
    (last_local_hash is null or last_local_hash ~ '^[a-f0-9]{64}$')
    and (last_remote_hash is null or last_remote_hash ~ '^[a-f0-9]{64}$')
    and (base_hash is null or base_hash ~ '^[a-f0-9]{64}$')
  );

create table public.calendar_sync_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  calendar_connection_id uuid not null,
  provider_calendar_id text not null,
  status text not null default 'full_sync_required',
  delivery_mode text not null default 'polling',
  sync_token_present boolean not null default false,
  full_sync_required boolean not null default true,
  sync_requested_at timestamptz default now(),
  last_full_sync_at timestamptz,
  last_incremental_sync_at timestamptz,
  last_successful_sync_at timestamptz,
  last_change_count integer not null default 0,
  locked_at timestamptz,
  locked_by text,
  last_error_code text,
  last_error_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_sync_states_owner_fk
    foreign key (calendar_connection_id, user_id)
    references public.calendar_connections (id, user_id) on delete cascade,
  constraint calendar_sync_states_calendar_unique
    unique (calendar_connection_id, provider_calendar_id),
  constraint calendar_sync_states_status_allowed
    check (status in ('idle', 'syncing', 'full_sync_required', 'error')),
  constraint calendar_sync_states_delivery_allowed check (delivery_mode in ('polling', 'push')),
  constraint calendar_sync_states_lock_consistent check (
    (status = 'syncing' and locked_at is not null and locked_by is not null)
    or status <> 'syncing'
  ),
  constraint calendar_sync_states_lengths check (
    char_length(provider_calendar_id) between 1 and 1024
    and (locked_by is null or char_length(locked_by) <= 100)
    and (last_error_code is null or char_length(last_error_code) <= 100)
  )
);

create table private.calendar_sync_state_secrets (
  sync_state_id uuid primary key references public.calendar_sync_states (id) on delete cascade,
  next_sync_token_encrypted jsonb not null,
  token_key_version integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_sync_state_secret_envelope
    check (jsonb_typeof(next_sync_token_encrypted) = 'object'),
  constraint calendar_sync_state_secret_key_version check (token_key_version > 0)
);

create table public.calendar_sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  calendar_connection_id uuid not null,
  calendar_event_id uuid references public.calendar_events (id) on delete set null,
  entity_type text not null,
  entity_id uuid not null,
  provider_event_id text not null,
  conflict_type text not null,
  status text not null default 'open',
  resolution text,
  reason_code text not null,
  local_title text,
  local_start_at timestamptz,
  local_location text,
  remote_title text,
  remote_start_at timestamptz,
  remote_location text,
  remote_etag text,
  base_hash text,
  local_hash text,
  remote_hash text,
  detected_at timestamptz not null default now(),
  resolved_at timestamptz,
  ignored_at timestamptz,
  resolution_claimed_at timestamptz,
  resolution_claimed_by text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_sync_conflicts_owner_fk
    foreign key (calendar_connection_id, user_id)
    references public.calendar_connections (id, user_id) on delete cascade,
  constraint calendar_sync_conflicts_idempotency_unique
    unique (calendar_connection_id, provider_event_id, conflict_type, remote_hash, status),
  constraint calendar_sync_conflicts_entity_type_allowed
    check (entity_type in ('course_schedule', 'assignment', 'exam')),
  constraint calendar_sync_conflicts_type_allowed check (conflict_type in (
    'both_modified', 'remote_deleted', 'local_deleted_remote_modified',
    'recurring_series_modified', 'recurring_instance_modified', 'etag_mismatch',
    'scope_or_access_changed'
  )),
  constraint calendar_sync_conflicts_status_allowed
    check (status in ('open', 'resolved', 'ignored', 'expired')),
  constraint calendar_sync_conflicts_resolution_allowed check (resolution is null or resolution in (
    'keep_local', 'keep_google', 'merge', 'recreate_google', 'detach', 'keep_both'
  )),
  constraint calendar_sync_conflicts_hashes check (
    (base_hash is null or base_hash ~ '^[a-f0-9]{64}$')
    and (local_hash is null or local_hash ~ '^[a-f0-9]{64}$')
    and (remote_hash is null or remote_hash ~ '^[a-f0-9]{64}$')
  ),
  constraint calendar_sync_conflicts_lengths check (
    char_length(provider_event_id) between 1 and 1024
    and char_length(reason_code) between 1 and 100
    and (local_title is null or char_length(local_title) <= 300)
    and (remote_title is null or char_length(remote_title) <= 300)
    and (local_location is null or char_length(local_location) <= 200)
    and (remote_location is null or char_length(remote_location) <= 200)
    and (remote_etag is null or char_length(remote_etag) <= 1024)
    and (resolution_claimed_by is null or char_length(resolution_claimed_by) <= 100)
  )
);

create table public.calendar_watch_channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  calendar_connection_id uuid not null,
  channel_id text not null unique,
  channel_token_hash text not null,
  resource_id text not null,
  provider_calendar_id text not null,
  status text not null default 'active',
  expires_at timestamptz not null,
  last_message_number bigint,
  last_notification_at timestamptz,
  stopped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_watch_channels_owner_fk
    foreign key (calendar_connection_id, user_id)
    references public.calendar_connections (id, user_id) on delete cascade,
  constraint calendar_watch_channels_status_allowed
    check (status in ('active', 'renewing', 'expired', 'stopped', 'error')),
  constraint calendar_watch_channels_token_hash check (channel_token_hash ~ '^[a-f0-9]{64}$'),
  constraint calendar_watch_channels_expiry check (expires_at > created_at),
  constraint calendar_watch_channels_lengths check (
    char_length(channel_id) between 16 and 64
    and char_length(resource_id) between 1 and 1024
    and char_length(provider_calendar_id) between 1 and 1024
  )
);

create table public.calendar_busy_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  calendar_connection_id uuid not null,
  provider_calendar_id text not null,
  display_name text not null,
  access_role text not null,
  selected boolean not null default false,
  last_refreshed_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_busy_sources_owner_fk
    foreign key (calendar_connection_id, user_id)
    references public.calendar_connections (id, user_id) on delete cascade,
  constraint calendar_busy_sources_unique unique (calendar_connection_id, provider_calendar_id),
  constraint calendar_busy_sources_lengths check (
    char_length(provider_calendar_id) between 1 and 1024
    and char_length(display_name) between 1 and 200
    and char_length(access_role) between 1 and 50
    and (last_error_code is null or char_length(last_error_code) <= 100)
  )
);

create table public.calendar_busy_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  busy_source_id uuid not null references public.calendar_busy_sources (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  source_hash text not null,
  cache_expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint calendar_busy_blocks_interval check (ends_at > starts_at),
  constraint calendar_busy_blocks_cache_expiry check (cache_expires_at > created_at),
  constraint calendar_busy_blocks_source_hash check (source_hash ~ '^[a-f0-9]{64}$')
);

create index calendar_sync_states_dispatch_idx
  on public.calendar_sync_states (sync_requested_at, updated_at)
  where status in ('idle', 'full_sync_required', 'error');
create index calendar_sync_states_user_idx on public.calendar_sync_states (user_id);
create unique index calendar_sync_conflicts_one_open_change
  on public.calendar_sync_conflicts (calendar_connection_id, provider_event_id, conflict_type, remote_hash)
  where status = 'open';
create index calendar_sync_conflicts_open_user_idx
  on public.calendar_sync_conflicts (user_id, detected_at desc) where status = 'open';
create index calendar_watch_channels_renew_idx
  on public.calendar_watch_channels (expires_at) where status = 'active';
create index calendar_watch_channels_connection_idx
  on public.calendar_watch_channels (calendar_connection_id);
create index calendar_busy_sources_selected_idx
  on public.calendar_busy_sources (calendar_connection_id, updated_at) where selected;
create index calendar_busy_blocks_user_time_idx
  on public.calendar_busy_blocks (user_id, starts_at, ends_at);
create index calendar_busy_blocks_expiry_idx on public.calendar_busy_blocks (cache_expires_at);

create trigger calendar_sync_states_set_updated_at before update on public.calendar_sync_states
for each row execute function private.handle_updated_at();
create trigger calendar_sync_state_secrets_set_updated_at before update on private.calendar_sync_state_secrets
for each row execute function private.handle_updated_at();
create trigger calendar_sync_conflicts_set_updated_at before update on public.calendar_sync_conflicts
for each row execute function private.handle_updated_at();
create trigger calendar_watch_channels_set_updated_at before update on public.calendar_watch_channels
for each row execute function private.handle_updated_at();
create trigger calendar_busy_sources_set_updated_at before update on public.calendar_busy_sources
for each row execute function private.handle_updated_at();

create or replace function private.ensure_calendar_sync_state()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and new.calendar_id is not null then
    insert into public.calendar_sync_states (
      user_id, calendar_connection_id, provider_calendar_id, delivery_mode
    ) values (
      new.user_id, new.id, new.calendar_id, 'polling'
    ) on conflict (calendar_connection_id, provider_calendar_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger calendar_connections_ensure_sync_state
after insert or update of status, calendar_id on public.calendar_connections
for each row execute function private.ensure_calendar_sync_state();

insert into public.calendar_sync_states (user_id, calendar_connection_id, provider_calendar_id)
select user_id, id, calendar_id from public.calendar_connections
where status = 'active' and calendar_id is not null
on conflict (calendar_connection_id, provider_calendar_id) do nothing;

create or replace function public.issue_calendar_oauth_state_v2(
  p_state_hash text,
  p_code_verifier_encrypted jsonb,
  p_redirect_path text,
  p_expires_at timestamptz,
  p_purpose text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid()); v_id uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_state_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_STATE_HASH'; end if;
  if p_purpose not in ('base', 'availability') then raise exception 'INVALID_OAUTH_PURPOSE'; end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '10 minutes' then
    raise exception 'INVALID_STATE_EXPIRY';
  end if;
  update public.calendar_oauth_states set status = 'revoked'
  where user_id = v_user_id and status = 'issued';
  insert into public.calendar_oauth_states (
    user_id, state_hash, code_verifier_encrypted, redirect_path, expires_at, purpose
  ) values (
    v_user_id, p_state_hash, p_code_verifier_encrypted, p_redirect_path, p_expires_at, p_purpose
  ) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.claim_calendar_sync_state(
  p_connection_id uuid,
  p_worker_id text,
  p_force_full boolean default false,
  p_lock_timeout_seconds integer default 300
) returns public.calendar_sync_states
language plpgsql security definer set search_path = '' as $$
declare v_state public.calendar_sync_states;
begin
  if p_worker_id is null or char_length(p_worker_id) not between 1 and 100 then
    raise exception 'INVALID_WORKER_ID';
  end if;
  insert into public.calendar_sync_states (user_id, calendar_connection_id, provider_calendar_id)
  select user_id, id, calendar_id from public.calendar_connections
  where id = p_connection_id and status = 'active' and calendar_id is not null
  on conflict (calendar_connection_id, provider_calendar_id) do nothing;
  select * into v_state from public.calendar_sync_states
  where calendar_connection_id = p_connection_id
    and (
      status <> 'syncing'
      or locked_at < now() - make_interval(secs => p_lock_timeout_seconds)
    )
  for update skip locked;
  if not found then raise exception 'CALENDAR_SYNC_NOT_CLAIMABLE'; end if;
  update public.calendar_sync_states set
    status = 'syncing', locked_at = now(), locked_by = p_worker_id,
    full_sync_required = full_sync_required or p_force_full,
    last_error_code = null, last_error_at = null
  where id = v_state.id returning * into v_state;
  return v_state;
end;
$$;

create or replace function public.get_calendar_sync_token(p_sync_state_id uuid)
returns jsonb language sql security definer set search_path = '' stable as $$
  select jsonb_build_object(
    'syncStateId', s.id,
    'userId', s.user_id,
    'connectionId', s.calendar_connection_id,
    'tokenEncrypted', secret.next_sync_token_encrypted,
    'tokenKeyVersion', secret.token_key_version
  )
  from public.calendar_sync_states s
  left join private.calendar_sync_state_secrets secret on secret.sync_state_id = s.id
  where s.id = p_sync_state_id;
$$;

create or replace function public.complete_calendar_inbound_sync(
  p_sync_state_id uuid,
  p_worker_id text,
  p_next_sync_token_encrypted jsonb,
  p_token_key_version integer,
  p_was_full_sync boolean,
  p_change_count integer
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_state public.calendar_sync_states;
begin
  select * into v_state from public.calendar_sync_states
  where id = p_sync_state_id and status = 'syncing' and locked_by = p_worker_id for update;
  if not found then return false; end if;
  if p_next_sync_token_encrypted is null or jsonb_typeof(p_next_sync_token_encrypted) <> 'object' then
    raise exception 'CALENDAR_SYNC_TOKEN_REQUIRED';
  end if;
  insert into private.calendar_sync_state_secrets (
    sync_state_id, next_sync_token_encrypted, token_key_version
  ) values (
    v_state.id, p_next_sync_token_encrypted, p_token_key_version
  ) on conflict (sync_state_id) do update set
    next_sync_token_encrypted = excluded.next_sync_token_encrypted,
    token_key_version = excluded.token_key_version;
  update public.calendar_sync_states set
    status = 'idle', sync_token_present = true, full_sync_required = false,
    sync_requested_at = null,
    last_full_sync_at = case when p_was_full_sync then now() else last_full_sync_at end,
    last_incremental_sync_at = case when p_was_full_sync then last_incremental_sync_at else now() end,
    last_successful_sync_at = now(), last_change_count = greatest(p_change_count, 0),
    locked_at = null, locked_by = null, last_error_code = null, last_error_at = null
  where id = v_state.id;
  update public.calendar_connections set last_successful_sync_at = now(),
    last_sync_error_code = null, last_sync_error_at = null
  where id = v_state.calendar_connection_id;
  return true;
end;
$$;

create or replace function public.fail_calendar_inbound_sync(
  p_sync_state_id uuid,
  p_worker_id text,
  p_error_code text,
  p_token_expired boolean default false
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_state public.calendar_sync_states;
begin
  select * into v_state from public.calendar_sync_states
  where id = p_sync_state_id and status = 'syncing' and locked_by = p_worker_id for update;
  if not found then return false; end if;
  if p_token_expired then
    delete from private.calendar_sync_state_secrets where sync_state_id = v_state.id;
  end if;
  update public.calendar_sync_states set
    status = case when p_token_expired then 'full_sync_required' else 'error' end,
    sync_token_present = case when p_token_expired then false else sync_token_present end,
    full_sync_required = full_sync_required or p_token_expired,
    sync_requested_at = now(), locked_at = null, locked_by = null,
    last_error_code = left(p_error_code, 100), last_error_at = now()
  where id = v_state.id;
  update public.calendar_connections set last_sync_error_code = left(p_error_code, 100),
    last_sync_error_at = now() where id = v_state.calendar_connection_id;
  return true;
end;
$$;

create or replace function public.request_calendar_inbound_sync(
  p_connection_id uuid,
  p_force_full boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid()); v_state_id uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  insert into public.calendar_sync_states (user_id, calendar_connection_id, provider_calendar_id)
  select user_id, id, calendar_id from public.calendar_connections
  where id = p_connection_id and user_id = v_user_id and status = 'active' and calendar_id is not null
  on conflict (calendar_connection_id, provider_calendar_id) do update set
    sync_requested_at = now(),
    full_sync_required = public.calendar_sync_states.full_sync_required or p_force_full,
    status = case when p_force_full and public.calendar_sync_states.status <> 'syncing'
      then 'full_sync_required' else public.calendar_sync_states.status end
  returning id into v_state_id;
  if v_state_id is null then raise exception 'CALENDAR_CONNECTION_NOT_ACTIVE'; end if;
  return v_state_id;
end;
$$;

create or replace function public.register_calendar_push_notification(
  p_channel_id text,
  p_channel_token_hash text,
  p_resource_id text,
  p_message_number bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_channel public.calendar_watch_channels; v_duplicate boolean;
begin
  select * into v_channel from public.calendar_watch_channels
  where channel_id = p_channel_id and channel_token_hash = p_channel_token_hash
    and resource_id = p_resource_id and status = 'active' and expires_at > now()
  for update;
  if not found then raise exception 'CALENDAR_WATCH_AUTH_FAILED' using errcode = '42501'; end if;
  v_duplicate := v_channel.last_message_number is not null
    and p_message_number <= v_channel.last_message_number;
  if not v_duplicate then
    update public.calendar_watch_channels set
      last_message_number = p_message_number, last_notification_at = now()
    where id = v_channel.id;
    update public.calendar_sync_states set sync_requested_at = now()
    where calendar_connection_id = v_channel.calendar_connection_id;
  end if;
  return jsonb_build_object(
    'accepted', not v_duplicate,
    'duplicate', v_duplicate,
    'connectionId', v_channel.calendar_connection_id
  );
end;
$$;

create or replace function public.resolve_calendar_sync_conflict(
  p_conflict_id uuid,
  p_resolution text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid()); v_conflict public.calendar_sync_conflicts;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_resolution not in ('keep_local', 'keep_google', 'merge', 'recreate_google', 'detach', 'keep_both') then
    raise exception 'INVALID_CONFLICT_RESOLUTION';
  end if;
  select * into v_conflict from public.calendar_sync_conflicts
  where id = p_conflict_id and user_id = v_user_id for update;
  if not found then raise exception 'CALENDAR_CONFLICT_NOT_FOUND'; end if;
  if v_conflict.status = 'resolved' then return v_conflict.resolution = p_resolution; end if;
  if v_conflict.status <> 'open' then return false; end if;
  update public.calendar_sync_conflicts set status = 'resolved', resolution = p_resolution,
    resolved_at = now(), ignored_at = null where id = v_conflict.id;
  return true;
end;
$$;

create or replace function public.claim_calendar_sync_conflict(
  p_conflict_id uuid,
  p_worker_id text,
  p_lock_timeout_seconds integer default 300
) returns public.calendar_sync_conflicts
language plpgsql security definer set search_path = '' as $$
declare v_conflict public.calendar_sync_conflicts;
begin
  if p_worker_id is null or char_length(p_worker_id) not between 1 and 100 then
    raise exception 'INVALID_WORKER_ID';
  end if;
  select * into v_conflict from public.calendar_sync_conflicts
  where id = p_conflict_id and status = 'open'
    and (
      resolution_claimed_at is null
      or resolution_claimed_at < now() - make_interval(secs => p_lock_timeout_seconds)
      or resolution_claimed_by = p_worker_id
    )
  for update skip locked;
  if not found then raise exception 'CALENDAR_CONFLICT_NOT_CLAIMABLE'; end if;
  update public.calendar_sync_conflicts set
    resolution_claimed_at = now(), resolution_claimed_by = p_worker_id
  where id = v_conflict.id returning * into v_conflict;
  return v_conflict;
end;
$$;

create or replace function public.complete_calendar_sync_conflict_resolution(
  p_conflict_id uuid,
  p_resolution text,
  p_worker_id text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_conflict public.calendar_sync_conflicts;
begin
  if p_resolution not in ('keep_local', 'keep_google', 'merge', 'recreate_google', 'detach', 'keep_both') then
    raise exception 'INVALID_CONFLICT_RESOLUTION';
  end if;
  select * into v_conflict from public.calendar_sync_conflicts
  where id = p_conflict_id for update;
  if not found then raise exception 'CALENDAR_CONFLICT_NOT_FOUND'; end if;
  if v_conflict.status = 'resolved' then return v_conflict.resolution = p_resolution; end if;
  if v_conflict.status <> 'open' or v_conflict.resolution_claimed_by <> p_worker_id then
    raise exception 'CALENDAR_CONFLICT_NOT_CLAIMED';
  end if;
  update public.calendar_sync_conflicts set status = 'resolved', resolution = p_resolution,
    resolved_at = now(), ignored_at = null,
    resolution_claimed_at = null, resolution_claimed_by = null
  where id = v_conflict.id;
  return true;
end;
$$;

create or replace function public.ignore_calendar_sync_conflict(p_conflict_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  update public.calendar_sync_conflicts set status = 'ignored', ignored_at = now(),
    expires_at = now() + interval '30 days'
  where id = p_conflict_id and user_id = v_user_id and status = 'open'
    and (resolution_claimed_at is null or resolution_claimed_at < now() - interval '5 minutes');
  return found;
end;
$$;

create or replace function public.set_calendar_busy_source_selection(
  p_connection_id uuid,
  p_source_ids uuid[]
) returns integer language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid()); v_count integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if not exists (select 1 from public.calendar_connections
    where id = p_connection_id and user_id = v_user_id and status = 'active') then
    raise exception 'CALENDAR_CONNECTION_NOT_ACTIVE';
  end if;
  update public.calendar_busy_sources set selected = id = any(coalesce(p_source_ids, '{}'::uuid[]))
  where calendar_connection_id = p_connection_id and user_id = v_user_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.cleanup_calendar_sync_metadata()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_resolved integer; v_ignored integer; v_channels integer; v_busy integer;
begin
  delete from public.calendar_sync_conflicts where status = 'resolved'
    and resolved_at < now() - interval '90 days'; get diagnostics v_resolved = row_count;
  delete from public.calendar_sync_conflicts where status = 'ignored'
    and ignored_at < now() - interval '30 days'; get diagnostics v_ignored = row_count;
  delete from public.calendar_watch_channels where status in ('expired', 'stopped')
    and coalesce(stopped_at, expires_at) < now() - interval '30 days'; get diagnostics v_channels = row_count;
  delete from public.calendar_busy_blocks where cache_expires_at < now() - interval '1 day';
  get diagnostics v_busy = row_count;
  return jsonb_build_object('resolvedConflicts', v_resolved, 'ignoredConflicts', v_ignored,
    'watchChannels', v_channels, 'busyBlocks', v_busy);
end;
$$;

-- Suppress outbox work while an inbound-safe-field update is being applied and permanently
-- stop outbound synchronization for mappings explicitly detached by the user.
create or replace function private.enqueue_calendar_sync(
  p_user_id uuid,
  p_entity_type text,
  p_entity_id uuid,
  p_operation text,
  p_payload jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_connection_id uuid;
  v_payload_hash text := encode(extensions.digest(coalesce(p_payload, '{}'::jsonb)::text, 'sha256'), 'hex');
  v_job_id uuid;
  v_idempotency_key text;
begin
  if exists (
    select 1 from public.calendar_events
    where user_id = p_user_id and entity_type = p_entity_type and entity_id = p_entity_id
      and (detached_at is not null or sync_suppressed_until > now())
  ) then return null; end if;
  select id into v_connection_id from public.calendar_connections
  where user_id = p_user_id and provider = 'google' and status = 'active'
  order by connected_at desc nulls last limit 1;
  if v_connection_id is null then return null; end if;
  v_idempotency_key := concat('calendar:', p_operation, ':', p_entity_type, ':', p_entity_id, ':', v_payload_hash);
  update public.calendar_sync_jobs set status = 'cancelled', completed_at = now(), last_error_code = 'SUPERSEDED'
  where calendar_connection_id = v_connection_id and entity_type = p_entity_type
    and entity_id = p_entity_id and status in ('pending', 'retry_wait');
  insert into public.calendar_sync_jobs (
    user_id, calendar_connection_id, entity_type, entity_id,
    operation, payload_hash, idempotency_key
  ) values (
    p_user_id, v_connection_id, p_entity_type, p_entity_id,
    p_operation, v_payload_hash, left(v_idempotency_key, 200)
  ) on conflict (idempotency_key) do update
    set available_at = least(public.calendar_sync_jobs.available_at, now())
  returning id into v_job_id;
  return v_job_id;
end;
$$;

alter table public.calendar_sync_states enable row level security;
alter table public.calendar_sync_conflicts enable row level security;
alter table public.calendar_watch_channels enable row level security;
alter table public.calendar_busy_sources enable row level security;
alter table public.calendar_busy_blocks enable row level security;
alter table public.calendar_sync_states force row level security;
alter table public.calendar_sync_conflicts force row level security;
alter table public.calendar_watch_channels force row level security;
alter table public.calendar_busy_sources force row level security;
alter table public.calendar_busy_blocks force row level security;

create policy calendar_sync_states_select_own on public.calendar_sync_states
for select to authenticated using ((select auth.uid()) = user_id);
create policy calendar_sync_conflicts_select_own on public.calendar_sync_conflicts
for select to authenticated using ((select auth.uid()) = user_id);
create policy calendar_watch_channels_select_own on public.calendar_watch_channels
for select to authenticated using ((select auth.uid()) = user_id);
create policy calendar_busy_sources_select_own on public.calendar_busy_sources
for select to authenticated using ((select auth.uid()) = user_id);
create policy calendar_busy_blocks_select_own on public.calendar_busy_blocks
for select to authenticated using ((select auth.uid()) = user_id);

revoke all on table public.calendar_sync_states, public.calendar_sync_conflicts,
  public.calendar_watch_channels, public.calendar_busy_sources, public.calendar_busy_blocks
  from public, anon, authenticated;
revoke all on table private.calendar_sync_state_secrets from public, anon, authenticated;
grant select on table public.calendar_sync_states, public.calendar_sync_conflicts,
  public.calendar_busy_sources, public.calendar_busy_blocks to authenticated;
grant select (id, user_id, calendar_connection_id, status, expires_at)
  on public.calendar_watch_channels to authenticated;
grant all on table public.calendar_sync_states, public.calendar_sync_conflicts,
  public.calendar_watch_channels, public.calendar_busy_sources, public.calendar_busy_blocks
  to service_role;
grant all on table private.calendar_sync_state_secrets to service_role;

revoke all on function public.issue_calendar_oauth_state_v2(text, jsonb, text, timestamptz, text),
  public.request_calendar_inbound_sync(uuid, boolean),
  public.resolve_calendar_sync_conflict(uuid, text),
  public.ignore_calendar_sync_conflict(uuid),
  public.set_calendar_busy_source_selection(uuid, uuid[]) from public, anon;
revoke all on function public.claim_calendar_sync_conflict(uuid, text, integer),
  public.complete_calendar_sync_conflict_resolution(uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.resolve_calendar_sync_conflict(uuid, text) from authenticated;
grant execute on function public.issue_calendar_oauth_state_v2(text, jsonb, text, timestamptz, text),
  public.request_calendar_inbound_sync(uuid, boolean),
  public.ignore_calendar_sync_conflict(uuid),
  public.set_calendar_busy_source_selection(uuid, uuid[]) to authenticated;
grant execute on function public.claim_calendar_sync_conflict(uuid, text, integer),
  public.complete_calendar_sync_conflict_resolution(uuid, text, text) to service_role;

revoke all on function public.claim_calendar_sync_state(uuid, text, boolean, integer),
  public.get_calendar_sync_token(uuid),
  public.complete_calendar_inbound_sync(uuid, text, jsonb, integer, boolean, integer),
  public.fail_calendar_inbound_sync(uuid, text, text, boolean),
  public.register_calendar_push_notification(text, text, text, bigint),
  public.cleanup_calendar_sync_metadata() from public, anon, authenticated;
grant execute on function public.claim_calendar_sync_state(uuid, text, boolean, integer),
  public.get_calendar_sync_token(uuid),
  public.complete_calendar_inbound_sync(uuid, text, jsonb, integer, boolean, integer),
  public.fail_calendar_inbound_sync(uuid, text, text, boolean),
  public.register_calendar_push_notification(text, text, text, bigint),
  public.cleanup_calendar_sync_metadata() to service_role;
