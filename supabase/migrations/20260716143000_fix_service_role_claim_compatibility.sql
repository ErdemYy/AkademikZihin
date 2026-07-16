begin;

create or replace function private.request_jwt_role()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    current_setting('request.jwt.claim.role', true),
    ''
  )
$$;

revoke all on function private.request_jwt_role() from public, anon, authenticated;

create or replace function public.record_security_event(
  p_user_id uuid,
  p_event_type text,
  p_severity text,
  p_source text,
  p_request_id uuid,
  p_ip_hash text,
  p_user_agent_hash text,
  p_metadata_json jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_serialized text := coalesce(p_metadata_json, '{}'::jsonb)::text;
begin
  if private.request_jwt_role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  if v_serialized ~* '(bearer |refresh[_-]?token|access[_-]?token|client[_-]?secret|password)' then
    raise exception 'SECURITY_EVENT_SECRET_REJECTED';
  end if;
  insert into public.security_events(
    user_id, event_type, severity, source, request_id, ip_hash, user_agent_hash, metadata_json
  ) values (
    p_user_id, p_event_type, p_severity, left(p_source, 80), p_request_id, p_ip_hash,
    p_user_agent_hash, coalesce(p_metadata_json, '{}'::jsonb)
  ) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.consume_rate_limit(
  p_key_hash text,
  p_scope text,
  p_limit integer,
  p_window_seconds integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_window timestamptz;
  v_count integer;
begin
  if private.request_jwt_role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  if p_key_hash !~ '^[a-f0-9]{64}$'
    or char_length(p_scope) not between 1 and 100
    or p_limit not between 1 and 100000
    or p_window_seconds not between 1 and 86400 then
    raise exception 'RATE_LIMIT_ARGUMENT_INVALID';
  end if;
  v_window := to_timestamp(
    floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds
  );
  insert into private.rate_limit_buckets(
    key_hash, scope, window_started_at, request_count, expires_at
  ) values (
    p_key_hash, p_scope, v_window, 1,
    v_window + make_interval(secs => p_window_seconds * 2)
  )
  on conflict(key_hash, scope, window_started_at) do update
    set request_count = private.rate_limit_buckets.request_count + 1,
        updated_at = v_now
  returning request_count into v_count;
  return jsonb_build_object(
    'allowed', v_count <= p_limit,
    'limit', p_limit,
    'remaining', greatest(0, p_limit - v_count),
    'retryAfterSeconds', greatest(
      1,
      ceil(extract(epoch from (
        v_window + make_interval(secs => p_window_seconds) - v_now
      )))::integer
    )
  );
end;
$$;

create or replace function public.claim_data_export_request(
  p_request_id uuid,
  p_verified_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.data_export_requests;
begin
  if private.request_jwt_role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  update public.data_export_requests
  set status = 'processing', claimed_at = now()
  where id = p_request_id
    and user_id = p_verified_user_id
    and status = 'queued'
  returning * into v_row;
  if v_row.id is null then
    return null;
  end if;
  return jsonb_build_object('id', v_row.id, 'userId', v_row.user_id, 'format', v_row.format);
end;
$$;

create or replace function public.complete_data_export_request(
  p_request_id uuid,
  p_verified_user_id uuid,
  p_storage_path text,
  p_manifest_json jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.request_jwt_role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  update public.data_export_requests
  set status = 'ready',
      storage_path = p_storage_path,
      manifest_json = p_manifest_json,
      completed_at = now(),
      expires_at = now() + interval '24 hours'
  where id = p_request_id
    and user_id = p_verified_user_id
    and status = 'processing';
  if not found then
    raise exception 'DATA_EXPORT_NOT_PROCESSING';
  end if;
end;
$$;

create or replace function public.claim_account_deletion_request(
  p_request_id uuid,
  p_verified_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.account_deletion_requests;
begin
  if private.request_jwt_role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  update public.account_deletion_requests
  set status = 'processing', claimed_at = now()
  where id = p_request_id
    and user_id = p_verified_user_id
    and status = 'confirmed'
    and scheduled_for <= now()
  returning * into v_row;
  if v_row.id is null then
    return null;
  end if;
  return jsonb_build_object('id', v_row.id, 'userId', v_row.user_id);
end;
$$;

create or replace function public.cleanup_expired_private_data(
  p_batch_size integer default 500,
  p_dry_run boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email_states integer;
  v_email_bodies integer;
  v_workflow integer;
  v_telegram integer;
  v_ai integer;
  v_delivery integer;
  v_busy integer;
  v_rate integer;
  v_security integer;
begin
  if private.request_jwt_role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  if p_batch_size not between 1 and 5000 then
    raise exception 'BATCH_SIZE_INVALID';
  end if;
  select count(*) into v_email_states from (
    select 1 from private.email_oauth_states
    where expires_at < now() - interval '1 day'
    limit p_batch_size
  ) s;
  select count(*) into v_email_bodies from (
    select 1 from private.email_message_bodies
    where expires_at < now()
    limit p_batch_size
  ) s;
  select count(*) into v_workflow from (
    select 1 from public.workflow_logs
    where created_at < now() - interval '90 days'
    limit p_batch_size
  ) s;
  select count(*) into v_telegram from (
    select 1 from public.telegram_updates
    where received_at < now() - interval '30 days'
    limit p_batch_size
  ) s;
  select count(*) into v_ai from (
    select 1 from public.ai_interactions
    where created_at < now() - interval '90 days'
    limit p_batch_size
  ) s;
  select count(*) into v_delivery from (
    select 1 from public.notification_deliveries
    where created_at < now() - interval '90 days'
    limit p_batch_size
  ) s;
  select count(*) into v_busy from (
    select 1 from public.calendar_busy_blocks
    where cache_expires_at < now()
    limit p_batch_size
  ) s;
  select count(*) into v_rate from (
    select 1 from private.rate_limit_buckets
    where expires_at < now()
    limit p_batch_size
  ) s;
  select count(*) into v_security from (
    select 1 from public.security_events
    where created_at < now() - interval '365 days'
    limit p_batch_size
  ) s;
  if not p_dry_run then
    delete from private.email_oauth_states where ctid in (
      select ctid from private.email_oauth_states
      where expires_at < now() - interval '1 day'
      limit p_batch_size
    );
    delete from private.email_message_bodies where ctid in (
      select ctid from private.email_message_bodies
      where expires_at < now()
      limit p_batch_size
    );
    delete from public.workflow_logs where ctid in (
      select ctid from public.workflow_logs
      where created_at < now() - interval '90 days'
      limit p_batch_size
    );
    delete from public.telegram_updates where ctid in (
      select ctid from public.telegram_updates
      where received_at < now() - interval '30 days'
      limit p_batch_size
    );
    delete from public.ai_interactions where ctid in (
      select ctid from public.ai_interactions
      where created_at < now() - interval '90 days'
      limit p_batch_size
    );
    delete from public.notification_deliveries where ctid in (
      select ctid from public.notification_deliveries
      where created_at < now() - interval '90 days'
      limit p_batch_size
    );
    delete from public.calendar_busy_blocks where ctid in (
      select ctid from public.calendar_busy_blocks
      where cache_expires_at < now()
      limit p_batch_size
    );
    delete from private.rate_limit_buckets where ctid in (
      select ctid from private.rate_limit_buckets
      where expires_at < now()
      limit p_batch_size
    );
    delete from public.security_events where ctid in (
      select ctid from public.security_events
      where created_at < now() - interval '365 days'
      limit p_batch_size
    );
    update public.data_export_requests
    set status = 'expired'
    where status in ('ready', 'downloaded')
      and expires_at < now();
  end if;
  return jsonb_build_object(
    'dryRun', p_dry_run,
    'emailOauthStates', v_email_states,
    'emailBodies', v_email_bodies,
    'workflowLogs', v_workflow,
    'telegramUpdates', v_telegram,
    'aiInteractions', v_ai,
    'notificationDeliveries', v_delivery,
    'busyBlocks', v_busy,
    'rateLimitBuckets', v_rate,
    'securityEvents', v_security
  );
end;
$$;

commit;
