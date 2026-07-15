create extension if not exists pgcrypto with schema extensions;

create table public.telegram_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  telegram_user_id bigint not null,
  telegram_chat_id bigint not null,
  telegram_username text,
  telegram_display_name text,
  status text not null default 'pending',
  initiated_at timestamptz not null default now(),
  linked_at timestamptz,
  revoked_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint telegram_connections_private_chat check (telegram_user_id = telegram_chat_id),
  constraint telegram_connections_status check (status in ('pending', 'active', 'revoked')),
  constraint telegram_connections_username_length check (
    telegram_username is null or char_length(telegram_username) between 1 and 32
  ),
  constraint telegram_connections_display_name_length check (
    telegram_display_name is null or char_length(telegram_display_name) <= 128
  )
);

create table public.telegram_link_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  status text not null default 'issued',
  expires_at timestamptz not null,
  claimed_at timestamptz,
  consumed_at timestamptz,
  revoked_at timestamptz,
  claim_attempts smallint not null default 0,
  connection_id uuid references public.telegram_connections (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint telegram_link_tokens_hash check (token_hash ~ '^[a-f0-9]{64}$'),
  constraint telegram_link_tokens_status check (
    status in ('issued', 'claimed', 'consumed', 'expired', 'revoked')
  ),
  constraint telegram_link_tokens_expiry check (expires_at > created_at),
  constraint telegram_link_tokens_attempts check (claim_attempts between 0 and 10)
);

create table public.telegram_updates (
  update_id bigint primary key,
  update_kind text not null,
  telegram_user_id bigint,
  telegram_chat_id bigint,
  message_id bigint,
  content_hash text,
  status text not null default 'received',
  result_code text,
  correlation_id uuid not null default gen_random_uuid(),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  constraint telegram_updates_kind check (
    update_kind in ('message', 'callback_query', 'unsupported')
  ),
  constraint telegram_updates_status check (
    status in ('received', 'processing', 'succeeded', 'rejected', 'failed')
  ),
  constraint telegram_updates_hash check (
    content_hash is null or content_hash ~ '^[a-f0-9]{64}$'
  ),
  constraint telegram_updates_result_code_length check (
    result_code is null or char_length(result_code) <= 100
  )
);

create table public.telegram_pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  connection_id uuid not null references public.telegram_connections (id) on delete cascade,
  source_update_id bigint not null references public.telegram_updates (update_id) on delete restrict,
  telegram_chat_id bigint not null,
  action_type text not null,
  structured_payload jsonb not null,
  source_text_hash text not null,
  confirm_token_hash text not null unique,
  reject_token_hash text not null unique,
  status text not null default 'pending',
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  rejected_at timestamptz,
  created_entity_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint telegram_pending_actions_source_unique unique (source_update_id),
  constraint telegram_pending_actions_type check (action_type in ('assignment', 'exam')),
  constraint telegram_pending_actions_payload_object check (jsonb_typeof(structured_payload) = 'object'),
  constraint telegram_pending_actions_source_hash check (source_text_hash ~ '^[a-f0-9]{64}$'),
  constraint telegram_pending_actions_confirm_hash check (confirm_token_hash ~ '^[a-f0-9]{64}$'),
  constraint telegram_pending_actions_reject_hash check (reject_token_hash ~ '^[a-f0-9]{64}$'),
  constraint telegram_pending_actions_status check (
    status in ('pending', 'confirmed', 'rejected', 'expired')
  ),
  constraint telegram_pending_actions_expiry check (expires_at > created_at)
);

create table public.ai_interactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  telegram_update_id bigint references public.telegram_updates (update_id) on delete set null,
  provider text not null,
  model text not null,
  schema_version text not null,
  source_text_hash text not null,
  status text not null,
  refusal_code text,
  duration_ms integer,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now(),
  constraint ai_interactions_provider_length check (char_length(provider) between 1 and 50),
  constraint ai_interactions_model_length check (char_length(model) between 1 and 100),
  constraint ai_interactions_schema_length check (char_length(schema_version) between 1 and 20),
  constraint ai_interactions_source_hash check (source_text_hash ~ '^[a-f0-9]{64}$'),
  constraint ai_interactions_status check (
    status in ('succeeded', 'refused', 'invalid', 'rate_limited', 'failed')
  ),
  constraint ai_interactions_refusal_length check (
    refusal_code is null or char_length(refusal_code) <= 100
  ),
  constraint ai_interactions_duration check (duration_ms is null or duration_ms >= 0),
  constraint ai_interactions_input_tokens check (input_tokens is null or input_tokens >= 0),
  constraint ai_interactions_output_tokens check (output_tokens is null or output_tokens >= 0)
);

create unique index telegram_connections_active_user_idx
  on public.telegram_connections (user_id) where status = 'active';
create unique index telegram_connections_active_telegram_user_idx
  on public.telegram_connections (telegram_user_id) where status = 'active';
create unique index telegram_connections_active_chat_idx
  on public.telegram_connections (telegram_chat_id) where status = 'active';
create index telegram_connections_user_status_idx
  on public.telegram_connections (user_id, status, created_at desc);
create index telegram_link_tokens_user_status_idx
  on public.telegram_link_tokens (user_id, status, expires_at desc);
create index telegram_link_tokens_connection_idx on public.telegram_link_tokens (connection_id);
create index telegram_updates_chat_received_idx
  on public.telegram_updates (telegram_chat_id, received_at desc);
create index telegram_pending_actions_user_status_idx
  on public.telegram_pending_actions (user_id, status, expires_at);
create index telegram_pending_actions_connection_idx
  on public.telegram_pending_actions (connection_id);
create index ai_interactions_user_created_idx
  on public.ai_interactions (user_id, created_at desc);
create index ai_interactions_update_idx on public.ai_interactions (telegram_update_id);

create trigger telegram_connections_set_updated_at
before update on public.telegram_connections
for each row execute function private.handle_updated_at();

create trigger telegram_link_tokens_set_updated_at
before update on public.telegram_link_tokens
for each row execute function private.handle_updated_at();

create trigger telegram_pending_actions_set_updated_at
before update on public.telegram_pending_actions
for each row execute function private.handle_updated_at();

alter table public.telegram_connections enable row level security;
alter table public.telegram_link_tokens enable row level security;
alter table public.telegram_updates enable row level security;
alter table public.telegram_pending_actions enable row level security;
alter table public.ai_interactions enable row level security;
alter table public.telegram_connections force row level security;
alter table public.telegram_link_tokens force row level security;
alter table public.telegram_updates force row level security;
alter table public.telegram_pending_actions force row level security;
alter table public.ai_interactions force row level security;

create policy telegram_connections_select_own on public.telegram_connections
for select to authenticated using ((select auth.uid()) = user_id);
create policy telegram_link_tokens_select_own on public.telegram_link_tokens
for select to authenticated using ((select auth.uid()) = user_id);

revoke all on table public.telegram_connections from public, anon, authenticated;
revoke all on table public.telegram_link_tokens from public, anon, authenticated;
revoke all on table public.telegram_updates from public, anon, authenticated;
revoke all on table public.telegram_pending_actions from public, anon, authenticated;
revoke all on table public.ai_interactions from public, anon, authenticated;
grant select on table public.telegram_connections, public.telegram_link_tokens to authenticated;
grant all on table public.telegram_connections, public.telegram_link_tokens,
  public.telegram_updates, public.telegram_pending_actions, public.ai_interactions to service_role;

create or replace function public.issue_telegram_link_token(
  p_token_hash text,
  p_expires_at timestamptz
) returns public.telegram_link_tokens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_token public.telegram_link_tokens;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_TOKEN_HASH'; end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '15 minutes' then
    raise exception 'INVALID_TOKEN_EXPIRY';
  end if;

  update public.telegram_link_tokens
  set status = 'revoked', revoked_at = now()
  where user_id = v_user_id and status in ('issued', 'claimed');

  insert into public.telegram_link_tokens (user_id, token_hash, expires_at)
  values (v_user_id, p_token_hash, p_expires_at)
  returning * into v_token;
  return v_token;
end;
$$;

create or replace function public.claim_telegram_link_token(
  p_token text,
  p_telegram_user_id bigint,
  p_telegram_chat_id bigint,
  p_username text default null,
  p_display_name text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(extensions.digest(p_token, 'sha256'), 'hex');
  v_token public.telegram_link_tokens;
  v_connection public.telegram_connections;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501'; end if;
  if p_telegram_user_id <= 0 or p_telegram_chat_id <> p_telegram_user_id then
    raise exception 'PRIVATE_CHAT_REQUIRED';
  end if;

  select * into v_token from public.telegram_link_tokens
  where token_hash = v_hash for update;
  if not found then raise exception 'LINK_TOKEN_INVALID'; end if;
  update public.telegram_link_tokens set claim_attempts = least(claim_attempts + 1, 10) where id = v_token.id;
  if v_token.status <> 'issued' then raise exception 'LINK_TOKEN_USED'; end if;
  if v_token.expires_at <= now() then
    update public.telegram_link_tokens set status = 'expired' where id = v_token.id;
    raise exception 'LINK_TOKEN_EXPIRED';
  end if;
  if exists (
    select 1 from public.telegram_connections
    where status = 'active' and telegram_user_id = p_telegram_user_id and user_id <> v_token.user_id
  ) then raise exception 'TELEGRAM_ACCOUNT_ALREADY_LINKED'; end if;

  update public.telegram_connections set status = 'revoked', revoked_at = now()
  where user_id = v_token.user_id and status = 'pending';
  insert into public.telegram_connections (
    user_id, telegram_user_id, telegram_chat_id, telegram_username, telegram_display_name
  ) values (
    v_token.user_id, p_telegram_user_id, p_telegram_chat_id,
    nullif(left(btrim(p_username), 32), ''), nullif(left(btrim(p_display_name), 128), '')
  ) returning * into v_connection;
  update public.telegram_link_tokens
  set status = 'claimed', claimed_at = now(), connection_id = v_connection.id
  where id = v_token.id;

  return jsonb_build_object(
    'connectionId', v_connection.id,
    'displayName', v_connection.telegram_display_name,
    'status', v_connection.status
  );
end;
$$;

create or replace function public.confirm_telegram_connection()
returns public.telegram_connections
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_connection public.telegram_connections;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  select * into v_connection from public.telegram_connections
  where user_id = v_user_id and status = 'pending'
  order by created_at desc limit 1 for update;
  if not found then raise exception 'PENDING_CONNECTION_NOT_FOUND'; end if;
  if exists (
    select 1 from public.telegram_connections
    where status = 'active' and telegram_user_id = v_connection.telegram_user_id
      and user_id <> v_user_id
  ) then raise exception 'TELEGRAM_ACCOUNT_ALREADY_LINKED'; end if;
  update public.telegram_connections set status = 'revoked', revoked_at = now()
  where user_id = v_user_id and status = 'active';
  update public.telegram_connections
  set status = 'active', linked_at = now(), revoked_at = null
  where id = v_connection.id returning * into v_connection;
  update public.telegram_link_tokens
  set status = 'consumed', consumed_at = now()
  where connection_id = v_connection.id and status = 'claimed';
  update public.notification_preferences set telegram_enabled = true where user_id = v_user_id;
  return v_connection;
end;
$$;

create or replace function public.reject_telegram_connection()
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid()); v_count integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  update public.telegram_connections set status = 'revoked', revoked_at = now()
  where user_id = v_user_id and status = 'pending';
  get diagnostics v_count = row_count;
  update public.telegram_link_tokens set status = 'revoked', revoked_at = now()
  where user_id = v_user_id and status in ('issued', 'claimed');
  return v_count > 0;
end;
$$;

create or replace function public.revoke_telegram_connection()
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid()); v_count integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  update public.telegram_connections set status = 'revoked', revoked_at = now()
  where user_id = v_user_id and status in ('pending', 'active');
  get diagnostics v_count = row_count;
  update public.telegram_link_tokens set status = 'revoked', revoked_at = now()
  where user_id = v_user_id and status in ('issued', 'claimed');
  update public.notification_preferences set telegram_enabled = false where user_id = v_user_id;
  return v_count > 0;
end;
$$;

create or replace function public.register_telegram_update(
  p_update_id bigint,
  p_update_kind text,
  p_telegram_user_id bigint default null,
  p_telegram_chat_id bigint default null,
  p_message_id bigint default null,
  p_content_hash text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_update public.telegram_updates; v_inserted boolean := true; v_user_id uuid;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501'; end if;
  insert into public.telegram_updates (
    update_id, update_kind, telegram_user_id, telegram_chat_id, message_id, content_hash, status
  ) values (p_update_id, p_update_kind, p_telegram_user_id, p_telegram_chat_id, p_message_id, p_content_hash, 'processing')
  on conflict (update_id) do nothing returning * into v_update;
  if not found then
    v_inserted := false;
    select * into v_update from public.telegram_updates where update_id = p_update_id;
  end if;
  select user_id into v_user_id from public.telegram_connections
  where status = 'active' and telegram_user_id = p_telegram_user_id and telegram_chat_id = p_telegram_chat_id;
  return jsonb_build_object(
    'accepted', v_inserted,
    'duplicate', not v_inserted,
    'correlationId', v_update.correlation_id,
    'status', v_update.status,
    'userId', v_user_id
  );
end;
$$;

create or replace function public.complete_telegram_update(
  p_update_id bigint, p_status text, p_result_code text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.role()) <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501'; end if;
  if p_status not in ('succeeded', 'rejected', 'failed') then raise exception 'INVALID_UPDATE_STATUS'; end if;
  update public.telegram_updates
  set status = p_status, result_code = left(p_result_code, 100), processed_at = now()
  where update_id = p_update_id;
  return found;
end;
$$;

create or replace function public.get_telegram_command_context(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path = '' stable as $$
declare v_user_id uuid; v_result jsonb;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501'; end if;
  select user_id into v_user_id from public.telegram_connections
  where status = 'active' and telegram_user_id = p_telegram_user_id;
  if v_user_id is null then return jsonb_build_object('linked', false); end if;
  select jsonb_build_object(
    'linked', true,
    'userId', v_user_id,
    'timezone', p.timezone,
    'locale', p.locale,
    'courses', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'code', c.code) order by c.name) from public.courses c where c.user_id = v_user_id and c.is_active), '[]'::jsonb),
    'assignments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'dueAt', a.due_at, 'status', a.status) order by a.due_at nulls last) from public.assignments a where a.user_id = v_user_id and a.status not in ('completed', 'cancelled') and (a.due_at is null or a.due_at <= now() + interval '30 days')), '[]'::jsonb),
    'exams', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'examAt', e.exam_at) order by e.exam_at) from public.exams e where e.user_id = v_user_id and e.exam_at >= now() and e.exam_at <= now() + interval '90 days'), '[]'::jsonb)
  ) into v_result from public.profiles p where p.id = v_user_id;
  return v_result;
end;
$$;

create or replace function public.create_telegram_pending_action(
  p_source_update_id bigint,
  p_telegram_user_id bigint,
  p_telegram_chat_id bigint,
  p_action_type text,
  p_structured_payload jsonb,
  p_source_text_hash text,
  p_confirm_token text,
  p_reject_token text,
  p_expires_at timestamptz,
  p_provider text,
  p_model text,
  p_schema_version text,
  p_duration_ms integer default null,
  p_input_tokens integer default null,
  p_output_tokens integer default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_connection public.telegram_connections; v_action public.telegram_pending_actions;
  v_confirm_token text := coalesce(nullif(p_confirm_token, ''), translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_'));
  v_reject_token text := coalesce(nullif(p_reject_token, ''), translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_'));
  v_source_hash text := case
    when p_source_text_hash ~ '^[a-f0-9]{64}$' then p_source_text_hash
    else encode(extensions.digest(p_source_text_hash, 'sha256'), 'hex')
  end;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501'; end if;
  select * into v_connection from public.telegram_connections
  where status = 'active' and telegram_user_id = p_telegram_user_id and telegram_chat_id = p_telegram_chat_id;
  if not found then raise exception 'TELEGRAM_CONNECTION_NOT_FOUND'; end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '30 minutes' then raise exception 'INVALID_ACTION_EXPIRY'; end if;
  if p_action_type not in ('assignment', 'exam') then raise exception 'INVALID_ACTION_TYPE'; end if;
  if (select count(*) from public.ai_interactions where user_id = v_connection.user_id and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'AI_RATE_LIMITED';
  end if;

  insert into public.telegram_pending_actions (
    user_id, connection_id, source_update_id, telegram_chat_id, action_type,
    structured_payload, source_text_hash, confirm_token_hash, reject_token_hash, expires_at
  ) values (
    v_connection.user_id, v_connection.id, p_source_update_id, p_telegram_chat_id, p_action_type,
    p_structured_payload, v_source_hash,
    encode(extensions.digest(v_confirm_token, 'sha256'), 'hex'),
    encode(extensions.digest(v_reject_token, 'sha256'), 'hex'), p_expires_at
  ) on conflict (source_update_id) do update set source_update_id = excluded.source_update_id
  returning * into v_action;

  insert into public.ai_interactions (
    user_id, telegram_update_id, provider, model, schema_version, source_text_hash,
    status, duration_ms, input_tokens, output_tokens
  ) values (
    v_connection.user_id, p_source_update_id, left(p_provider, 50), left(p_model, 100),
    left(p_schema_version, 20), v_source_hash, 'succeeded', p_duration_ms,
    p_input_tokens, p_output_tokens
  );
  return jsonb_build_object(
    'actionId', v_action.id,
    'confirmToken', v_confirm_token,
    'rejectToken', v_reject_token,
    'status', v_action.status,
    'expiresAt', v_action.expires_at
  );
end;
$$;

create or replace function public.resolve_telegram_pending_action(
  p_callback_token text,
  p_telegram_user_id bigint,
  p_telegram_chat_id bigint,
  p_decision text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_hash text := encode(extensions.digest(p_callback_token, 'sha256'), 'hex');
  v_action public.telegram_pending_actions;
  v_entity_id uuid;
  v_course_id uuid;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501'; end if;
  if p_decision not in ('confirm', 'reject') then raise exception 'INVALID_DECISION'; end if;
  select a.* into v_action
  from public.telegram_pending_actions a
  join public.telegram_connections c on c.id = a.connection_id
  where c.status = 'active' and c.telegram_user_id = p_telegram_user_id
    and c.telegram_chat_id = p_telegram_chat_id
    and ((p_decision = 'confirm' and a.confirm_token_hash = v_hash)
      or (p_decision = 'reject' and a.reject_token_hash = v_hash))
  for update of a;
  if not found then raise exception 'PENDING_ACTION_NOT_FOUND'; end if;
  if v_action.status = 'confirmed' then
    return jsonb_build_object('duplicate', true, 'status', 'confirmed', 'entityId', v_action.created_entity_id);
  elsif v_action.status = 'rejected' then
    return jsonb_build_object('duplicate', true, 'status', 'rejected', 'entityId', null);
  elsif v_action.expires_at <= now() then
    update public.telegram_pending_actions set status = 'expired' where id = v_action.id;
    return jsonb_build_object('duplicate', false, 'status', 'expired', 'entityId', null);
  end if;

  if p_decision = 'reject' then
    update public.telegram_pending_actions set status = 'rejected', rejected_at = now()
    where id = v_action.id;
    return jsonb_build_object('duplicate', false, 'status', 'rejected', 'entityId', null);
  end if;

  if nullif(v_action.structured_payload ->> 'courseId', '') is not null then
    v_course_id := (v_action.structured_payload ->> 'courseId')::uuid;
    if not exists (select 1 from public.courses where id = v_course_id and user_id = v_action.user_id and is_active) then
      raise exception 'COURSE_NOT_FOUND';
    end if;
  end if;
  if v_action.action_type = 'assignment' then
    insert into public.assignments (
      user_id, course_id, title, description, due_at, priority, source_type, source_reference
    ) values (
      v_action.user_id, v_course_id, v_action.structured_payload ->> 'title',
      nullif(v_action.structured_payload ->> 'description', ''),
      nullif(v_action.structured_payload ->> 'dueAt', '')::timestamptz,
      coalesce(nullif(v_action.structured_payload ->> 'priority', ''), 'medium'),
      'telegram', 'telegram-update:' || v_action.source_update_id
    ) returning id into v_entity_id;
  else
    if v_course_id is null then raise exception 'COURSE_REQUIRED'; end if;
    insert into public.exams (user_id, course_id, exam_type, title, exam_at, location)
    values (
      v_action.user_id, v_course_id,
      coalesce(nullif(v_action.structured_payload ->> 'examType', ''), 'other'),
      v_action.structured_payload ->> 'title',
      (v_action.structured_payload ->> 'examAt')::timestamptz,
      nullif(v_action.structured_payload ->> 'location', '')
    ) returning id into v_entity_id;
  end if;
  update public.telegram_pending_actions
  set status = 'confirmed', confirmed_at = now(), created_entity_id = v_entity_id
  where id = v_action.id;
  return jsonb_build_object('duplicate', false, 'status', 'confirmed', 'entityId', v_entity_id);
end;
$$;

revoke all on function public.issue_telegram_link_token(text, timestamptz) from public, anon;
revoke all on function public.claim_telegram_link_token(text, bigint, bigint, text, text) from public, anon, authenticated;
revoke all on function public.confirm_telegram_connection() from public, anon;
revoke all on function public.reject_telegram_connection() from public, anon;
revoke all on function public.revoke_telegram_connection() from public, anon;
revoke all on function public.register_telegram_update(bigint, text, bigint, bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.complete_telegram_update(bigint, text, text) from public, anon, authenticated;
revoke all on function public.get_telegram_command_context(bigint) from public, anon, authenticated;
revoke all on function public.create_telegram_pending_action(bigint, bigint, bigint, text, jsonb, text, text, text, timestamptz, text, text, text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.resolve_telegram_pending_action(text, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.issue_telegram_link_token(text, timestamptz),
  public.confirm_telegram_connection(), public.reject_telegram_connection(),
  public.revoke_telegram_connection() to authenticated;
grant execute on function public.claim_telegram_link_token(text, bigint, bigint, text, text),
  public.register_telegram_update(bigint, text, bigint, bigint, bigint, text),
  public.complete_telegram_update(bigint, text, text),
  public.get_telegram_command_context(bigint),
  public.create_telegram_pending_action(bigint, bigint, bigint, text, jsonb, text, text, text, timestamptz, text, text, text, integer, integer, integer),
  public.resolve_telegram_pending_action(text, bigint, bigint, text) to service_role;
