-- AkademikZihin FAZ 17: centralized security events, rate limits and privacy lifecycle.

create table public.security_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  severity text not null default 'info',
  source text not null,
  request_id uuid,
  ip_hash text,
  user_agent_hash text,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint security_events_type_allowed check(event_type in (
    'login_failure','rate_limit_exceeded','oauth_state_rejected','webhook_auth_failed',
    'rls_access_denied','suspicious_file_upload','prompt_injection_detected',
    'integration_revoked','account_export_requested','account_deletion_requested',
    'session_revoked','data_retention_cleanup'
  )),
  constraint security_events_severity_allowed check(severity in ('info','warning','high','critical')),
  constraint security_events_source_length check(char_length(source) between 1 and 80),
  constraint security_events_hashes check(
    (ip_hash is null or ip_hash ~ '^[a-f0-9]{64}$')
    and (user_agent_hash is null or user_agent_hash ~ '^[a-f0-9]{64}$')
  ),
  constraint security_events_metadata_object check(
    jsonb_typeof(metadata_json)='object' and pg_column_size(metadata_json)<=8192
  )
);

create table public.data_export_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued',
  format text not null default 'json',
  storage_path text,
  manifest_json jsonb,
  requested_at timestamptz not null default now(),
  claimed_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz,
  downloaded_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint data_export_status_allowed check(status in (
    'queued','processing','ready','downloaded','failed','expired'
  )),
  constraint data_export_format_allowed check(format in ('json','zip')),
  constraint data_export_storage_path_safe check(
    storage_path is null or (
      storage_path like 'exports/%'
      and storage_path not like '%..%'
      and storage_path not like '%\%'
      and char_length(storage_path)<=500
    )
  ),
  constraint data_export_manifest_safe check(
    manifest_json is null or (
      jsonb_typeof(manifest_json)='object' and pg_column_size(manifest_json)<=32768
    )
  ),
  constraint data_export_error_length check(last_error_code is null or char_length(last_error_code)<=100)
);

create unique index data_export_one_active_user_idx
  on public.data_export_requests(user_id)
  where status in ('queued','processing','ready');
create index data_export_dispatch_idx on public.data_export_requests(status,requested_at)
  where status='queued';
create index data_export_expiry_idx on public.data_export_requests(expires_at)
  where status in ('ready','downloaded');

create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'awaiting_reauthentication',
  requested_at timestamptz not null default now(),
  confirmed_at timestamptz,
  scheduled_for timestamptz,
  claimed_at timestamptz,
  completed_at timestamptz,
  provider_cleanup_json jsonb not null default '{}'::jsonb,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_deletion_status_allowed check(status in (
    'awaiting_reauthentication','confirmed','processing','completed','failed','cancelled'
  )),
  constraint account_deletion_cleanup_object check(
    jsonb_typeof(provider_cleanup_json)='object' and pg_column_size(provider_cleanup_json)<=16384
  ),
  constraint account_deletion_error_length check(
    last_error_code is null or char_length(last_error_code)<=100
  )
);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('user-exports','user-exports',false,52428800,array['application/json','application/zip'])
on conflict(id) do update set
  public=false,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists academic_documents_insert_own on storage.objects;
drop policy if exists academic_documents_select_own on storage.objects;
create policy academic_documents_insert_own on storage.objects for insert to authenticated
with check(
  bucket_id='academic-documents'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and name not like '%..%'
  and name not like '%\%'
  and name not like '/%'
  and char_length(name)<=500
);
create policy academic_documents_select_own on storage.objects for select to authenticated
using(
  bucket_id='academic-documents'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and name not like '%..%'
  and name not like '%\%'
  and name not like '/%'
);

create unique index account_deletion_one_active_user_idx
  on public.account_deletion_requests(user_id)
  where status in ('awaiting_reauthentication','confirmed','processing');
create index account_deletion_dispatch_idx
  on public.account_deletion_requests(status,scheduled_for)
  where status='confirmed';

create table private.rate_limit_buckets (
  key_hash text not null,
  scope text not null,
  window_started_at timestamptz not null,
  request_count integer not null default 1,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key(key_hash,scope,window_started_at),
  constraint rate_limit_key_hash check(key_hash ~ '^[a-f0-9]{64}$'),
  constraint rate_limit_scope check(char_length(scope) between 1 and 100),
  constraint rate_limit_count check(request_count between 1 and 100000)
);
create index rate_limit_expiry_idx on private.rate_limit_buckets(expires_at);

create trigger data_export_requests_updated before update on public.data_export_requests
for each row execute function private.handle_updated_at();
create trigger account_deletion_requests_updated before update on public.account_deletion_requests
for each row execute function private.handle_updated_at();

alter table public.security_events enable row level security;
alter table public.security_events force row level security;
alter table public.data_export_requests enable row level security;
alter table public.data_export_requests force row level security;
alter table public.account_deletion_requests enable row level security;
alter table public.account_deletion_requests force row level security;

create policy security_events_read_own on public.security_events for select to authenticated
using ((select auth.uid())=user_id);
create policy data_export_requests_read_own on public.data_export_requests for select to authenticated
using ((select auth.uid())=user_id);
create policy account_deletion_requests_read_own on public.account_deletion_requests for select to authenticated
using ((select auth.uid())=user_id);

revoke all on public.security_events,public.data_export_requests,
  public.account_deletion_requests from public,anon,authenticated;
grant select on public.security_events,public.data_export_requests,
  public.account_deletion_requests to authenticated;
grant all on public.security_events,public.data_export_requests,
  public.account_deletion_requests to service_role;
revoke all on schema private from public,anon,authenticated;

create or replace function public.record_security_event(
  p_user_id uuid,p_event_type text,p_severity text,p_source text,p_request_id uuid,
  p_ip_hash text,p_user_agent_hash text,p_metadata_json jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;v_serialized text:=coalesce(p_metadata_json,'{}'::jsonb)::text;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role'
    then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if v_serialized ~* '(bearer |refresh[_-]?token|access[_-]?token|client[_-]?secret|password)'
    then raise exception 'SECURITY_EVENT_SECRET_REJECTED';end if;
  insert into public.security_events(
    user_id,event_type,severity,source,request_id,ip_hash,user_agent_hash,metadata_json
  ) values(
    p_user_id,p_event_type,p_severity,left(p_source,80),p_request_id,p_ip_hash,
    p_user_agent_hash,coalesce(p_metadata_json,'{}'::jsonb)
  ) returning id into v_id;
  return v_id;
end;$$;

create or replace function public.consume_rate_limit(
  p_key_hash text,p_scope text,p_limit integer,p_window_seconds integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_now timestamptz:=now();v_window timestamptz;v_count integer;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role'
    then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if p_key_hash!~'^[a-f0-9]{64}$' or char_length(p_scope) not between 1 and 100
    or p_limit not between 1 and 100000 or p_window_seconds not between 1 and 86400
    then raise exception 'RATE_LIMIT_ARGUMENT_INVALID';end if;
  v_window:=to_timestamp(floor(extract(epoch from v_now)/p_window_seconds)*p_window_seconds);
  insert into private.rate_limit_buckets(
    key_hash,scope,window_started_at,request_count,expires_at
  ) values(p_key_hash,p_scope,v_window,1,v_window+make_interval(secs=>p_window_seconds*2))
  on conflict(key_hash,scope,window_started_at) do update
    set request_count=private.rate_limit_buckets.request_count+1,updated_at=v_now
  returning request_count into v_count;
  return jsonb_build_object(
    'allowed',v_count<=p_limit,'limit',p_limit,'remaining',greatest(0,p_limit-v_count),
    'retryAfterSeconds',greatest(1,ceil(extract(epoch from (v_window+
      make_interval(secs=>p_window_seconds)-v_now)))::integer)
  );
end;$$;

create or replace function public.request_own_data_export(p_format text default 'json')
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v_id uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  select id into v_id from public.data_export_requests
  where user_id=v_user and status in ('queued','processing','ready')
  order by requested_at desc limit 1;
  if v_id is not null then return v_id;end if;
  insert into public.data_export_requests(user_id,format)
  values(v_user,case when p_format='zip' then 'zip' else 'json' end)
  returning id into v_id;
  return v_id;
end;$$;

create or replace function public.claim_data_export_request(p_request_id uuid,p_verified_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_row public.data_export_requests;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role'
    then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  update public.data_export_requests set status='processing',claimed_at=now()
  where id=p_request_id and user_id=p_verified_user_id and status='queued'
  returning * into v_row;
  if v_row.id is null then return null;end if;
  return jsonb_build_object('id',v_row.id,'userId',v_row.user_id,'format',v_row.format);
end;$$;

create or replace function public.complete_data_export_request(
  p_request_id uuid,p_verified_user_id uuid,p_storage_path text,p_manifest_json jsonb
) returns void language plpgsql security definer set search_path='' as $$
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role'
    then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  update public.data_export_requests set status='ready',storage_path=p_storage_path,
    manifest_json=p_manifest_json,completed_at=now(),expires_at=now()+interval '24 hours'
  where id=p_request_id and user_id=p_verified_user_id and status='processing';
  if not found then raise exception 'DATA_EXPORT_NOT_PROCESSING';end if;
end;$$;

create or replace function public.request_own_account_deletion()
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v_id uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  select id into v_id from public.account_deletion_requests
  where user_id=v_user and status in ('awaiting_reauthentication','confirmed','processing')
  order by requested_at desc limit 1;
  if v_id is not null then return v_id;end if;
  insert into public.account_deletion_requests(user_id) values(v_user) returning id into v_id;
  return v_id;
end;$$;

create or replace function public.confirm_own_account_deletion(p_request_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v_iat bigint;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  v_iat := (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'iat')::bigint;
  if v_iat is null or to_timestamp(v_iat)<now()-interval '10 minutes'
    then raise exception 'RECENT_REAUTHENTICATION_REQUIRED' using errcode='42501';end if;
  update public.account_deletion_requests set status='confirmed',confirmed_at=now(),
    scheduled_for=now()+interval '24 hours'
  where id=p_request_id and user_id=v_user and status='awaiting_reauthentication';
  if not found then raise exception 'ACCOUNT_DELETION_NOT_CONFIRMABLE';end if;
end;$$;

create or replace function public.claim_account_deletion_request(
  p_request_id uuid,p_verified_user_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_row public.account_deletion_requests;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role'
    then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  update public.account_deletion_requests set status='processing',claimed_at=now()
  where id=p_request_id and user_id=p_verified_user_id and status='confirmed'
    and scheduled_for<=now()
  returning * into v_row;
  if v_row.id is null then return null;end if;
  return jsonb_build_object('id',v_row.id,'userId',v_row.user_id);
end;$$;

create or replace function public.cleanup_expired_private_data(
  p_batch_size integer default 500,p_dry_run boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_email_states integer;v_email_bodies integer;v_workflow integer;
  v_telegram integer;v_ai integer;v_delivery integer;v_busy integer;v_rate integer;
  v_security integer;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role'
    then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if p_batch_size not between 1 and 5000 then raise exception 'BATCH_SIZE_INVALID';end if;
  select count(*) into v_email_states from (
    select 1 from private.email_oauth_states where expires_at<now()-interval '1 day'
    limit p_batch_size
  ) s;
  select count(*) into v_email_bodies from (
    select 1 from private.email_message_bodies where expires_at<now() limit p_batch_size
  ) s;
  select count(*) into v_workflow from (
    select 1 from public.workflow_logs where created_at<now()-interval '90 days' limit p_batch_size
  ) s;
  select count(*) into v_telegram from (
    select 1 from public.telegram_updates where received_at<now()-interval '30 days' limit p_batch_size
  ) s;
  select count(*) into v_ai from (
    select 1 from public.ai_interactions where created_at<now()-interval '90 days' limit p_batch_size
  ) s;
  select count(*) into v_delivery from (
    select 1 from public.notification_deliveries where created_at<now()-interval '90 days'
    limit p_batch_size
  ) s;
  select count(*) into v_busy from (
    select 1 from public.calendar_busy_blocks where cache_expires_at<now() limit p_batch_size
  ) s;
  select count(*) into v_rate from (
    select 1 from private.rate_limit_buckets where expires_at<now() limit p_batch_size
  ) s;
  select count(*) into v_security from (
    select 1 from public.security_events where created_at<now()-interval '365 days'
    limit p_batch_size
  ) s;
  if not p_dry_run then
    delete from private.email_oauth_states where ctid in (
      select ctid from private.email_oauth_states where expires_at<now()-interval '1 day'
      limit p_batch_size
    );
    delete from private.email_message_bodies where ctid in (
      select ctid from private.email_message_bodies where expires_at<now() limit p_batch_size
    );
    delete from public.workflow_logs where ctid in (
      select ctid from public.workflow_logs where created_at<now()-interval '90 days'
      limit p_batch_size
    );
    delete from public.telegram_updates where ctid in (
      select ctid from public.telegram_updates where received_at<now()-interval '30 days'
      limit p_batch_size
    );
    delete from public.ai_interactions where ctid in (
      select ctid from public.ai_interactions where created_at<now()-interval '90 days'
      limit p_batch_size
    );
    delete from public.notification_deliveries where ctid in (
      select ctid from public.notification_deliveries where created_at<now()-interval '90 days'
      limit p_batch_size
    );
    delete from public.calendar_busy_blocks where ctid in (
      select ctid from public.calendar_busy_blocks where cache_expires_at<now() limit p_batch_size
    );
    delete from private.rate_limit_buckets where ctid in (
      select ctid from private.rate_limit_buckets where expires_at<now() limit p_batch_size
    );
    delete from public.security_events where ctid in (
      select ctid from public.security_events where created_at<now()-interval '365 days'
      limit p_batch_size
    );
    update public.data_export_requests set status='expired'
    where status in ('ready','downloaded') and expires_at<now();
  end if;
  return jsonb_build_object(
    'dryRun',p_dry_run,'emailOauthStates',v_email_states,'emailBodies',v_email_bodies,
    'workflowLogs',v_workflow,'telegramUpdates',v_telegram,'aiInteractions',v_ai,
    'notificationDeliveries',v_delivery,'busyBlocks',v_busy,'rateLimitBuckets',v_rate,
    'securityEvents',v_security
  );
end;$$;

-- Replace the deprecated role helper in live function bodies without changing historical migrations.
do $$
declare v record;v_definition text;
begin
  for v in
    select p.oid
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','private')
      and p.prosrc like ('%' || 'auth.' || 'role()' || '%')
  loop
    v_definition:=pg_get_functiondef(v.oid);
    v_definition:=replace(
      v_definition,
      'auth.' || 'role()',
      'current_setting(''request.jwt.claim.role'', true)'
    );
    execute v_definition;
  end loop;
end;$$;

-- PUBLIC never receives implicit execute; explicit role grants below are authoritative.
do $$
declare v record;
begin
  for v in
    select p.oid::regprocedure as signature
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','private')
  loop
    execute format('revoke execute on function %s from public',v.signature);
  end loop;
end;$$;

revoke all on function public.record_security_event(uuid,text,text,text,uuid,text,text,jsonb),
  public.consume_rate_limit(text,text,integer,integer),
  public.claim_data_export_request(uuid,uuid),
  public.complete_data_export_request(uuid,uuid,text,jsonb),
  public.claim_account_deletion_request(uuid,uuid),
  public.cleanup_expired_private_data(integer,boolean) from public,anon,authenticated;
revoke all on function public.request_own_data_export(text),
  public.request_own_account_deletion(),public.confirm_own_account_deletion(uuid)
  from public,anon;

grant execute on function public.request_own_data_export(text),
  public.request_own_account_deletion(),public.confirm_own_account_deletion(uuid)
  to authenticated;
grant execute on function public.record_security_event(uuid,text,text,text,uuid,text,text,jsonb),
  public.consume_rate_limit(text,text,integer,integer),
  public.claim_data_export_request(uuid,uuid),
  public.complete_data_export_request(uuid,uuid,text,jsonb),
  public.claim_account_deletion_request(uuid,uuid),
  public.cleanup_expired_private_data(integer,boolean) to service_role;
