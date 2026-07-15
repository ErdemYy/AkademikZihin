-- AkademikZihin FAZ 4: secure automation request ledger and workflow diagnostics.

create table public.automation_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workflow_name text not null,
  operation text not null,
  request_id uuid not null,
  correlation_id uuid not null,
  idempotency_key text not null,
  nonce uuid not null,
  payload_sha256 text not null,
  status text not null default 'received',
  response_status_code integer,
  response_body jsonb,
  error_code text,
  received_at timestamptz not null default now(),
  expires_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint automation_requests_request_id_unique unique (request_id),
  constraint automation_requests_nonce_unique unique (nonce),
  constraint automation_requests_workflow_idempotency_unique
    unique (workflow_name, idempotency_key),
  constraint automation_requests_workflow_name_valid check (
    char_length(btrim(workflow_name)) between 1 and 100
  ),
  constraint automation_requests_operation_allowed check (operation = 'integration.ping'),
  constraint automation_requests_idempotency_key_valid check (
    char_length(idempotency_key) between 1 and 200
    and idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]*$'
  ),
  constraint automation_requests_payload_sha256_valid check (
    payload_sha256 ~ '^[0-9a-f]{64}$'
  ),
  constraint automation_requests_status_allowed check (
    status in ('received', 'processing', 'succeeded', 'failed', 'rejected')
  ),
  constraint automation_requests_response_status_valid check (
    response_status_code is null or response_status_code between 100 and 599
  ),
  constraint automation_requests_error_code_length check (
    error_code is null or char_length(error_code) <= 100
  ),
  constraint automation_requests_expiry_order check (expires_at >= received_at),
  constraint automation_requests_completion_order check (
    completed_at is null or completed_at >= received_at
  )
);

create table public.workflow_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  workflow_name text not null,
  workflow_version text,
  execution_id text,
  request_id uuid,
  correlation_id uuid,
  idempotency_key text,
  status text not null,
  started_at timestamptz,
  finished_at timestamptz,
  duration_ms integer,
  error_code text,
  error_message text,
  last_node text,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint workflow_logs_workflow_name_valid check (
    char_length(btrim(workflow_name)) between 1 and 100
  ),
  constraint workflow_logs_workflow_version_length check (
    workflow_version is null or char_length(workflow_version) <= 40
  ),
  constraint workflow_logs_execution_id_length check (
    execution_id is null or char_length(execution_id) <= 100
  ),
  constraint workflow_logs_idempotency_key_length check (
    idempotency_key is null or char_length(idempotency_key) <= 200
  ),
  constraint workflow_logs_status_allowed check (
    status in ('queued', 'running', 'succeeded', 'failed', 'rejected', 'duplicate')
  ),
  constraint workflow_logs_duration_nonnegative check (
    duration_ms is null or duration_ms >= 0
  ),
  constraint workflow_logs_time_order check (
    finished_at is null or started_at is null or finished_at >= started_at
  ),
  constraint workflow_logs_error_code_length check (
    error_code is null or char_length(error_code) <= 100
  ),
  constraint workflow_logs_error_message_length check (
    error_message is null or char_length(error_message) <= 1000
  ),
  constraint workflow_logs_last_node_length check (
    last_node is null or char_length(last_node) <= 200
  ),
  constraint workflow_logs_metadata_object check (jsonb_typeof(metadata_json) = 'object')
);

create table private.automation_request_nonces (
  nonce uuid primary key,
  workflow_name text not null,
  idempotency_key text not null,
  observed_at timestamptz not null default now(),
  constraint automation_request_nonces_workflow_name_valid check (
    char_length(btrim(workflow_name)) between 1 and 100
  ),
  constraint automation_request_nonces_idempotency_key_valid check (
    char_length(idempotency_key) between 1 and 200
  )
);

create index automation_request_nonces_observed_at_idx
  on private.automation_request_nonces (observed_at);

revoke all on table private.automation_request_nonces from public, anon, authenticated;
grant usage on schema private to service_role;
grant select, insert on table private.automation_request_nonces to service_role;

create index automation_requests_user_created_idx
  on public.automation_requests (user_id, created_at desc);
create index automation_requests_status_created_idx
  on public.automation_requests (status, created_at);
create index automation_requests_expires_at_idx
  on public.automation_requests (expires_at);
create index automation_requests_correlation_id_idx
  on public.automation_requests (correlation_id);

create index workflow_logs_user_created_idx
  on public.workflow_logs (user_id, created_at desc);
create index workflow_logs_workflow_created_idx
  on public.workflow_logs (workflow_name, created_at desc);
create index workflow_logs_status_created_idx
  on public.workflow_logs (status, created_at desc);
create index workflow_logs_request_id_idx on public.workflow_logs (request_id);
create index workflow_logs_correlation_id_idx on public.workflow_logs (correlation_id);
create index workflow_logs_execution_id_idx on public.workflow_logs (execution_id);

create trigger automation_requests_set_updated_at
before update on public.automation_requests
for each row execute function private.handle_updated_at();

alter table public.automation_requests enable row level security;
alter table public.workflow_logs enable row level security;
alter table public.automation_requests force row level security;
alter table public.workflow_logs force row level security;

revoke all on table public.automation_requests from public, anon, authenticated;
revoke all on table public.workflow_logs from public, anon, authenticated;
grant select, insert, update on table public.automation_requests to service_role;
grant select, insert on table public.workflow_logs to service_role;

create or replace function public.register_automation_request(
  p_user_id uuid,
  p_workflow_name text,
  p_operation text,
  p_request_id uuid,
  p_correlation_id uuid,
  p_idempotency_key text,
  p_nonce uuid,
  p_payload_sha256 text,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  existing_request public.automation_requests%rowtype;
  inserted_request public.automation_requests%rowtype;
begin
  insert into private.automation_request_nonces (nonce, workflow_name, idempotency_key)
  values (p_nonce, p_workflow_name, p_idempotency_key);

  if exists (
    select 1 from public.automation_requests where request_id = p_request_id
  ) then
    return jsonb_build_object('action', 'replay');
  end if;

  insert into public.automation_requests (
    user_id,
    workflow_name,
    operation,
    request_id,
    correlation_id,
    idempotency_key,
    nonce,
    payload_sha256,
    status,
    expires_at
  )
  values (
    p_user_id,
    p_workflow_name,
    p_operation,
    p_request_id,
    p_correlation_id,
    p_idempotency_key,
    p_nonce,
    p_payload_sha256,
    'processing',
    p_expires_at
  )
  on conflict (workflow_name, idempotency_key) do nothing
  returning * into inserted_request;

  if inserted_request.id is not null then
    return jsonb_build_object(
      'action', 'created',
      'requestId', inserted_request.request_id
    );
  end if;

  select *
  into existing_request
  from public.automation_requests
  where workflow_name = p_workflow_name
    and idempotency_key = p_idempotency_key;

  if existing_request.payload_sha256 <> p_payload_sha256
    or existing_request.user_id <> p_user_id
    or existing_request.operation <> p_operation then
    return jsonb_build_object(
      'action', 'conflict',
      'requestId', existing_request.request_id
    );
  end if;

  return jsonb_build_object(
    'action', 'duplicate',
    'requestId', existing_request.request_id,
    'status', existing_request.status,
    'responseStatusCode', existing_request.response_status_code,
    'responseBody', existing_request.response_body
  );
exception
  when unique_violation then
    return jsonb_build_object('action', 'replay');
end;
$$;

create or replace function public.complete_automation_request(
  p_request_id uuid,
  p_response_status_code integer,
  p_response_body jsonb
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with updated as (
    update public.automation_requests
    set status = 'succeeded',
        response_status_code = p_response_status_code,
        response_body = p_response_body,
        error_code = null,
        completed_at = now()
    where request_id = p_request_id
      and status in ('received', 'processing')
    returning 1
  )
  select exists(select 1 from updated);
$$;

create or replace function public.fail_automation_request(
  p_request_id uuid,
  p_status text,
  p_response_status_code integer,
  p_error_code text,
  p_response_body jsonb default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_status not in ('failed', 'rejected') then
    raise exception 'invalid automation failure status';
  end if;

  update public.automation_requests
  set status = p_status,
      response_status_code = p_response_status_code,
      response_body = p_response_body,
      error_code = left(p_error_code, 100),
      completed_at = now()
  where request_id = p_request_id
    and status in ('received', 'processing');

  return found;
end;
$$;

create or replace function public.append_workflow_log(
  p_user_id uuid,
  p_workflow_name text,
  p_workflow_version text,
  p_execution_id text,
  p_request_id uuid,
  p_correlation_id uuid,
  p_idempotency_key text,
  p_status text,
  p_started_at timestamptz,
  p_finished_at timestamptz,
  p_duration_ms integer,
  p_error_code text,
  p_error_message text,
  p_last_node text,
  p_metadata_json jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  log_id uuid;
begin
  insert into public.workflow_logs (
    user_id,
    workflow_name,
    workflow_version,
    execution_id,
    request_id,
    correlation_id,
    idempotency_key,
    status,
    started_at,
    finished_at,
    duration_ms,
    error_code,
    error_message,
    last_node,
    metadata_json
  )
  values (
    p_user_id,
    p_workflow_name,
    left(p_workflow_version, 40),
    left(p_execution_id, 100),
    p_request_id,
    p_correlation_id,
    left(p_idempotency_key, 200),
    p_status,
    p_started_at,
    p_finished_at,
    p_duration_ms,
    left(p_error_code, 100),
    left(p_error_message, 1000),
    left(p_last_node, 200),
    coalesce(p_metadata_json, '{}'::jsonb)
  )
  returning id into log_id;

  return log_id;
end;
$$;

revoke all on function public.register_automation_request(
  uuid, text, text, uuid, uuid, text, uuid, text, timestamptz
) from public, anon, authenticated;
revoke all on function public.complete_automation_request(uuid, integer, jsonb)
  from public, anon, authenticated;
revoke all on function public.fail_automation_request(uuid, text, integer, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.append_workflow_log(
  uuid, text, text, text, uuid, uuid, text, text, timestamptz, timestamptz,
  integer, text, text, text, jsonb
) from public, anon, authenticated;

grant execute on function public.register_automation_request(
  uuid, text, text, uuid, uuid, text, uuid, text, timestamptz
) to service_role;
grant execute on function public.complete_automation_request(uuid, integer, jsonb)
  to service_role;
grant execute on function public.fail_automation_request(uuid, text, integer, text, jsonb)
  to service_role;
grant execute on function public.append_workflow_log(
  uuid, text, text, text, uuid, uuid, text, text, timestamptz, timestamptz,
  integer, text, text, text, jsonb
) to service_role;

create or replace function public.process_integration_ping(
  p_user_id uuid,
  p_request_id uuid,
  p_correlation_id uuid,
  p_idempotency_key text,
  p_nonce uuid,
  p_payload_sha256 text,
  p_expires_at timestamptz,
  p_execution_id text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  registration jsonb;
  action text;
  received_at timestamptz := now();
  response_body jsonb;
begin
  registration := public.register_automation_request(
    p_user_id,
    'WF-00',
    'integration.ping',
    p_request_id,
    p_correlation_id,
    p_idempotency_key,
    p_nonce,
    p_payload_sha256,
    p_expires_at
  );
  action := registration ->> 'action';

  if action = 'created' then
    perform public.append_workflow_log(
      p_user_id, 'WF-00', '1.0.0', p_execution_id, p_request_id,
      p_correlation_id, p_idempotency_key, 'running', received_at, null,
      null, null, null, 'Process Integration Ping',
      jsonb_build_object('operation', 'integration.ping')
    );

    response_body := jsonb_build_object(
      'ok', true,
      'schemaVersion', '1',
      'operation', 'integration.ping',
      'requestId', p_request_id,
      'correlationId', p_correlation_id,
      'executionId', p_execution_id,
      'duplicate', false,
      'data', jsonb_build_object('pong', true, 'receivedAt', received_at)
    );

    perform public.complete_automation_request(p_request_id, 200, response_body);
    perform public.append_workflow_log(
      p_user_id, 'WF-00', '1.0.0', p_execution_id, p_request_id,
      p_correlation_id, p_idempotency_key, 'succeeded', received_at, now(),
      greatest(0, floor(extract(epoch from (now() - received_at)) * 1000)::integer),
      null, null, 'Respond to Webhook',
      jsonb_build_object('operation', 'integration.ping')
    );
    return jsonb_build_object('httpStatus', 200, 'body', response_body);
  end if;

  if action = 'duplicate' then
    response_body := jsonb_build_object(
      'ok', true,
      'schemaVersion', '1',
      'operation', 'integration.ping',
      'requestId', p_request_id,
      'correlationId', p_correlation_id,
      'executionId', p_execution_id,
      'duplicate', true,
      'data', jsonb_build_object('pong', true, 'receivedAt', received_at)
    );
    perform public.append_workflow_log(
      p_user_id, 'WF-00', '1.0.0', p_execution_id, p_request_id,
      p_correlation_id, p_idempotency_key, 'duplicate', received_at, now(), 0,
      'AUTOMATION_DUPLICATE_REQUEST', null, 'Process Integration Ping',
      jsonb_build_object('operation', 'integration.ping')
    );
    return jsonb_build_object('httpStatus', 200, 'body', response_body);
  end if;

  response_body := jsonb_build_object(
    'ok', false,
    'schemaVersion', '1',
    'operation', 'integration.ping',
    'requestId', p_request_id,
    'correlationId', p_correlation_id,
    'error', jsonb_build_object(
      'code', case when action = 'conflict'
        then 'AUTOMATION_DUPLICATE_REQUEST'
        else 'AUTOMATION_REPLAY_REJECTED' end,
      'message', case when action = 'conflict'
        then 'Bu anahtarla farklı bir istek daha önce işlendi.'
        else 'İstek güvenlik doğrulamasından geçmedi.' end,
      'retryable', false
    )
  );
  perform public.append_workflow_log(
    p_user_id, 'WF-00', '1.0.0', p_execution_id, p_request_id,
    p_correlation_id, p_idempotency_key, 'rejected', received_at, now(), 0,
    response_body -> 'error' ->> 'code', response_body -> 'error' ->> 'message',
    'Process Integration Ping', jsonb_build_object('operation', 'integration.ping')
  );
  return jsonb_build_object('httpStatus', 409, 'body', response_body);
end;
$$;

revoke all on function public.process_integration_ping(
  uuid, uuid, uuid, text, uuid, text, timestamptz, text
) from public, anon, authenticated;
grant execute on function public.process_integration_ping(
  uuid, uuid, uuid, text, uuid, text, timestamptz, text
) to service_role;
