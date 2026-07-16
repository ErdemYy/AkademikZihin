-- FAZ 16: secure academic email ingestion, analysis and explicit confirmation.

create table public.email_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  status text not null default 'pending',
  account_email text,
  granted_scopes text[] not null default '{}'::text[],
  provider_cursor text,
  last_sync_at timestamptz,
  last_successful_sync_at timestamptz,
  last_error_code text,
  initial_sync_after timestamptz not null default (now() - interval '14 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_connections_id_user_unique unique(id,user_id),
  constraint email_connections_provider_unique unique(user_id,provider,account_email),
  constraint email_connections_provider_allowed check(provider in ('gmail','imap','mock')),
  constraint email_connections_status_allowed check(status in (
    'pending','active','reauthorization_required','revoked','error'
  )),
  constraint email_connections_lengths check(
    account_email is null or char_length(account_email) between 3 and 320
  )
);

create table private.email_connection_secrets (
  connection_id uuid primary key references public.email_connections(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  secret_envelope jsonb not null,
  key_version integer not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_connection_secrets_owner_fk
    foreign key(connection_id,user_id) references public.email_connections(id,user_id) on delete cascade,
  constraint email_connection_secrets_envelope check(
    jsonb_typeof(secret_envelope)='object'
    and secret_envelope->>'algorithm'='A256GCM'
  ),
  constraint email_connection_secrets_key_version check(key_version > 0)
);

create table public.email_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid not null,
  provider_message_id text not null,
  provider_thread_id text,
  sender_name text,
  sender_address text not null,
  subject text not null,
  received_at timestamptz not null,
  content_sha256 text not null,
  safe_excerpt text,
  processing_status text not null default 'pending',
  classification text not null default 'unknown',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_messages_id_user_unique unique(id,user_id),
  constraint email_messages_connection_owner_fk
    foreign key(connection_id,user_id) references public.email_connections(id,user_id) on delete cascade,
  constraint email_messages_provider_unique unique(connection_id,provider_message_id),
  constraint email_messages_sha256 check(content_sha256 ~ '^[a-f0-9]{64}$'),
  constraint email_messages_status_allowed check(processing_status in (
    'pending','processing','processed','ignored','failed'
  )),
  constraint email_messages_classification_allowed check(classification in (
    'assignment','exam','schedule_change','announcement','document','unknown'
  )),
  constraint email_messages_lengths check(
    char_length(provider_message_id) between 1 and 512
    and (provider_thread_id is null or char_length(provider_thread_id)<=512)
    and (sender_name is null or char_length(sender_name)<=300)
    and char_length(sender_address) between 3 and 320
    and char_length(subject) between 1 and 500
    and (safe_excerpt is null or char_length(safe_excerpt)<=1200)
  )
);

create table private.email_message_bodies (
  email_message_id uuid primary key references public.email_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  sanitized_text text not null,
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now(),
  constraint email_message_bodies_owner_fk
    foreign key(email_message_id,user_id) references public.email_messages(id,user_id) on delete cascade,
  constraint email_message_bodies_text_length check(char_length(sanitized_text) between 1 and 20000)
);

create table private.email_oauth_states (
  state_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_verifier_encrypted jsonb not null,
  redirect_path text not null default '/email/connections',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint email_oauth_states_hash check(state_hash ~ '^[a-f0-9]{64}$'),
  constraint email_oauth_states_envelope check(
    jsonb_typeof(code_verifier_encrypted)='object'
    and code_verifier_encrypted->>'algorithm'='A256GCM'
  ),
  constraint email_oauth_states_redirect check(
    redirect_path like '/email%' and redirect_path not like '//%' and redirect_path not like '%\%'
  )
);

create table public.email_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email_message_id uuid not null,
  file_name text not null,
  declared_mime_type text not null,
  detected_mime_type text,
  file_size bigint not null,
  content_sha256 text not null,
  document_id uuid,
  processing_status text not null default 'metadata_only',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_attachments_message_owner_fk
    foreign key(email_message_id,user_id) references public.email_messages(id,user_id) on delete cascade,
  constraint email_attachments_document_owner_fk
    foreign key(document_id,user_id) references public.documents(id,user_id) on delete set null(document_id),
  constraint email_attachments_message_hash_unique unique(email_message_id,content_sha256),
  constraint email_attachments_sha256 check(content_sha256 ~ '^[a-f0-9]{64}$'),
  constraint email_attachments_size check(file_size between 1 and 26214400),
  constraint email_attachments_status_allowed check(processing_status in (
    'metadata_only','awaiting_validation','validated','rejected','processing','ready','failed'
  )),
  constraint email_attachments_lengths check(
    char_length(file_name) between 1 and 255
    and char_length(declared_mime_type) between 1 and 200
    and (detected_mime_type is null or char_length(detected_mime_type)<=200)
  )
);

create table public.email_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email_message_id uuid not null,
  status text not null default 'pending',
  attempt_count integer not null default 0,
  max_attempts integer not null default 5,
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error_code text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_processing_jobs_message_owner_fk
    foreign key(email_message_id,user_id) references public.email_messages(id,user_id) on delete cascade,
  constraint email_processing_jobs_message_unique unique(email_message_id),
  constraint email_processing_jobs_status_allowed check(status in (
    'pending','processing','retry_wait','completed','failed','cancelled'
  )),
  constraint email_processing_jobs_attempts check(
    attempt_count between 0 and max_attempts and max_attempts between 1 and 20
  ),
  constraint email_processing_jobs_lock check(
    (status='processing' and locked_at is not null and locked_by is not null)
    or status<>'processing'
  )
);

create table public.email_extractions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email_message_id uuid not null,
  extraction_type text not null,
  confidence numeric(4,3) not null,
  status text not null default 'draft',
  parsed_payload jsonb not null default '{}'::jsonb,
  source_excerpt text not null,
  confirmation_token_hash text,
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_entity_type text,
  created_entity_id uuid,
  confirmed_at timestamptz,
  rejected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_extractions_message_owner_fk
    foreign key(email_message_id,user_id) references public.email_messages(id,user_id) on delete cascade,
  constraint email_extractions_message_type_unique unique(email_message_id,extraction_type),
  constraint email_extractions_type_allowed check(extraction_type in (
    'assignment','exam','schedule_change','announcement','document','unknown'
  )),
  constraint email_extractions_status_allowed check(status in (
    'draft','needs_clarification','awaiting_confirmation','confirmed',
    'rejected','expired','failed'
  )),
  constraint email_extractions_confidence check(confidence between 0 and 1),
  constraint email_extractions_payload check(
    jsonb_typeof(parsed_payload)='object' and pg_column_size(parsed_payload)<=16384
  ),
  constraint email_extractions_excerpt check(char_length(source_excerpt) between 1 and 1200),
  constraint email_extractions_token_hash check(
    confirmation_token_hash is null or confirmation_token_hash ~ '^[a-f0-9]{64}$'
  ),
  constraint email_extractions_entity_type check(
    created_entity_type is null or created_entity_type in (
      'assignment','exam','schedule_change_proposal','announcement','document'
    )
  )
);

create table public.email_sender_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_pattern text not null,
  subject_pattern text,
  action text not null default 'allow',
  course_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_sender_rules_course_owner_fk
    foreign key(course_id,user_id) references public.courses(id,user_id) on delete cascade,
  constraint email_sender_rules_unique unique(user_id,sender_pattern,subject_pattern),
  constraint email_sender_rules_action_allowed check(action in ('allow','ignore','trusted')),
  constraint email_sender_rules_lengths check(
    char_length(sender_pattern) between 1 and 320
    and (subject_pattern is null or char_length(subject_pattern)<=300)
  )
);

create index email_connections_user_status_idx on public.email_connections(user_id,status);
create index email_messages_user_received_idx on public.email_messages(user_id,received_at desc);
create index email_messages_connection_status_idx on public.email_messages(connection_id,processing_status);
create index email_attachments_user_message_idx on public.email_attachments(user_id,email_message_id);
create index email_jobs_dispatch_idx on public.email_processing_jobs(available_at,created_at)
  where status in ('pending','retry_wait');
create index email_extractions_user_status_idx on public.email_extractions(user_id,status,created_at desc);
create index email_sender_rules_user_active_idx on public.email_sender_rules(user_id,is_active);

create trigger email_connections_updated before update on public.email_connections
for each row execute function private.handle_updated_at();
create trigger email_connection_secrets_updated before update on private.email_connection_secrets
for each row execute function private.handle_updated_at();
create trigger email_messages_updated before update on public.email_messages
for each row execute function private.handle_updated_at();
create trigger email_attachments_updated before update on public.email_attachments
for each row execute function private.handle_updated_at();
create trigger email_processing_jobs_updated before update on public.email_processing_jobs
for each row execute function private.handle_updated_at();
create trigger email_extractions_updated before update on public.email_extractions
for each row execute function private.handle_updated_at();
create trigger email_sender_rules_updated before update on public.email_sender_rules
for each row execute function private.handle_updated_at();

alter table public.email_connections enable row level security;
alter table public.email_connections force row level security;
alter table public.email_messages enable row level security;
alter table public.email_messages force row level security;
alter table public.email_attachments enable row level security;
alter table public.email_attachments force row level security;
alter table public.email_processing_jobs enable row level security;
alter table public.email_processing_jobs force row level security;
alter table public.email_extractions enable row level security;
alter table public.email_extractions force row level security;
alter table public.email_sender_rules enable row level security;
alter table public.email_sender_rules force row level security;
alter table private.email_connection_secrets enable row level security;
alter table private.email_connection_secrets force row level security;
alter table private.email_message_bodies enable row level security;
alter table private.email_message_bodies force row level security;
alter table private.email_oauth_states enable row level security;
alter table private.email_oauth_states force row level security;

create policy email_connections_read_own on public.email_connections for select to authenticated
using((select auth.uid())=user_id);
create policy email_connections_insert_mock_own on public.email_connections for insert to authenticated
with check((select auth.uid())=user_id and provider='mock' and status='active');
create policy email_connections_update_own on public.email_connections for update to authenticated
using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy email_messages_read_own on public.email_messages for select to authenticated
using((select auth.uid())=user_id);
create policy email_attachments_read_own on public.email_attachments for select to authenticated
using((select auth.uid())=user_id);
create policy email_jobs_read_own on public.email_processing_jobs for select to authenticated
using((select auth.uid())=user_id);
create policy email_extractions_read_own on public.email_extractions for select to authenticated
using((select auth.uid())=user_id);
create policy email_extractions_update_own on public.email_extractions for update to authenticated
using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy email_sender_rules_all_own on public.email_sender_rules for all to authenticated
using((select auth.uid())=user_id) with check((select auth.uid())=user_id);

grant select,insert,update on public.email_connections to authenticated;
grant select on public.email_messages,public.email_attachments,public.email_processing_jobs to authenticated;
grant select,update on public.email_extractions to authenticated;
grant select,insert,update,delete on public.email_sender_rules to authenticated;
grant all on public.email_connections,public.email_messages,public.email_attachments,
  public.email_processing_jobs,public.email_extractions,public.email_sender_rules to service_role;
grant all on private.email_connection_secrets,private.email_message_bodies to service_role;
grant all on private.email_oauth_states to service_role;

create or replace function private.delete_email_connection_secrets()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='revoked' and old.status is distinct from 'revoked' then
    delete from private.email_connection_secrets where connection_id=new.id;
    delete from private.email_message_bodies where user_id=new.user_id;
  end if;
  return new;
end;$$;
revoke all on function private.delete_email_connection_secrets() from public,anon,authenticated;
create trigger email_connections_secret_cleanup after update of status on public.email_connections
for each row execute function private.delete_email_connection_secrets();

create or replace function public.create_mock_email_connection()
returns uuid language plpgsql set search_path='' as $$
declare v_user uuid:=(select auth.uid());v_id uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  insert into public.email_connections(user_id,provider,status,account_email,granted_scopes)
  values(v_user,'mock','active','student@example.test',array['mock:academic-email:readonly'])
  on conflict(user_id,provider,account_email) do update
    set status='active',last_error_code=null,updated_at=now()
  returning id into v_id;
  return v_id;
end;$$;

create or replace function public.prepare_email_connection(
  p_user_id uuid,p_provider text,p_account_email text,p_granted_scopes text[]
) returns uuid language plpgsql set search_path='' as $$
declare v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if p_provider not in ('gmail','imap','mock') then raise exception 'EMAIL_PROVIDER_INVALID';end if;
  insert into public.email_connections(user_id,provider,status,account_email,granted_scopes)
  values(p_user_id,p_provider,'pending',lower(p_account_email),coalesce(p_granted_scopes,'{}'))
  on conflict(user_id,provider,account_email) do update
    set status='pending',granted_scopes=excluded.granted_scopes,last_error_code=null,updated_at=now()
  returning id into v_id;
  return v_id;
end;$$;

create or replace function public.issue_email_oauth_state(
  p_user_id uuid,p_state_hash text,p_code_verifier_encrypted jsonb,
  p_redirect_path text,p_expires_at timestamptz
) returns void language plpgsql set search_path='' as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if p_expires_at<=now() or p_expires_at>now()+interval '10 minutes'
    then raise exception 'EMAIL_OAUTH_EXPIRY_INVALID';end if;
  insert into private.email_oauth_states(
    state_hash,user_id,code_verifier_encrypted,redirect_path,expires_at
  ) values(p_state_hash,p_user_id,p_code_verifier_encrypted,p_redirect_path,p_expires_at);
end;$$;

create or replace function public.consume_email_oauth_state(
  p_user_id uuid,p_state_hash text
) returns jsonb language plpgsql set search_path='' as $$
declare v_state private.email_oauth_states;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  update private.email_oauth_states set consumed_at=now()
  where state_hash=p_state_hash and user_id=p_user_id and consumed_at is null and expires_at>now()
  returning * into v_state;
  if v_state.state_hash is null then raise exception 'EMAIL_OAUTH_STATE_INVALID';end if;
  return jsonb_build_object(
    'codeVerifierEncrypted',v_state.code_verifier_encrypted,
    'redirectPath',v_state.redirect_path
  );
end;$$;

create or replace function public.save_email_connection_secret(
  p_connection_id uuid,p_verified_user_id uuid,p_secret_envelope jsonb,
  p_key_version integer,p_expires_at timestamptz
) returns void language plpgsql set search_path='' as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if not exists(select 1 from public.email_connections where id=p_connection_id and user_id=p_verified_user_id)
    then raise exception 'EMAIL_CONNECTION_NOT_FOUND';end if;
  insert into private.email_connection_secrets(connection_id,user_id,secret_envelope,key_version,expires_at)
  values(p_connection_id,p_verified_user_id,p_secret_envelope,p_key_version,p_expires_at)
  on conflict(connection_id) do update set
    secret_envelope=excluded.secret_envelope,key_version=excluded.key_version,
    expires_at=excluded.expires_at,updated_at=now();
end;$$;

create or replace function public.get_email_connection_secret(
  p_connection_id uuid,p_verified_user_id uuid
) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'connectionId',s.connection_id,'userId',s.user_id,'secretEnvelope',s.secret_envelope,
    'keyVersion',s.key_version,'expiresAt',s.expires_at
  )
  from private.email_connection_secrets s
  where s.connection_id=p_connection_id and s.user_id=p_verified_user_id
    and coalesce(current_setting('request.jwt.claim.role', true), '')='service_role'
$$;

create or replace function public.activate_email_connection(
  p_connection_id uuid,p_verified_user_id uuid,p_account_email text,p_granted_scopes text[]
) returns void language plpgsql set search_path='' as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  update public.email_connections set status='active',account_email=lower(p_account_email),
    granted_scopes=coalesce(p_granted_scopes,'{}'),last_error_code=null
  where id=p_connection_id and user_id=p_verified_user_id;
  if not found then raise exception 'EMAIL_CONNECTION_NOT_FOUND';end if;
end;$$;

create or replace function public.revoke_email_connection(p_connection_id uuid)
returns void language plpgsql set search_path='' as $$
declare v_user uuid:=(select auth.uid());
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  update public.email_connections set status='revoked',provider_cursor=null,last_error_code=null
  where id=p_connection_id and user_id=v_user;
  if not found then raise exception 'EMAIL_CONNECTION_NOT_FOUND';end if;
end;$$;

create or replace function public.ingest_email_message(
  p_verified_user_id uuid,p_connection_id uuid,p_provider_message_id text,p_provider_thread_id text,
  p_sender_name text,p_sender_address text,p_subject text,p_received_at timestamptz,
  p_content_sha256 text,p_safe_excerpt text,p_sanitized_text text,p_attachments jsonb default '[]'::jsonb
) returns uuid language plpgsql set search_path='' as $$
declare v_id uuid;v_attachment jsonb;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  if not exists(select 1 from public.email_connections where id=p_connection_id and user_id=p_verified_user_id and status='active')
    then raise exception 'EMAIL_CONNECTION_NOT_ACTIVE';end if;
  insert into public.email_messages(
    user_id,connection_id,provider_message_id,provider_thread_id,sender_name,sender_address,
    subject,received_at,content_sha256,safe_excerpt
  ) values(
    p_verified_user_id,p_connection_id,p_provider_message_id,p_provider_thread_id,left(p_sender_name,300),
    lower(p_sender_address),left(p_subject,500),p_received_at,p_content_sha256,left(p_safe_excerpt,1200)
  ) on conflict(connection_id,provider_message_id) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.email_messages
    where connection_id=p_connection_id and provider_message_id=p_provider_message_id;
    return v_id;
  end if;
  insert into private.email_message_bodies(email_message_id,user_id,sanitized_text)
  values(v_id,p_verified_user_id,left(p_sanitized_text,20000));
  if jsonb_typeof(p_attachments)='array' then
    for v_attachment in select value from jsonb_array_elements(p_attachments) loop
      insert into public.email_attachments(
        user_id,email_message_id,file_name,declared_mime_type,detected_mime_type,
        file_size,content_sha256,processing_status
      ) values(
        p_verified_user_id,v_id,left(v_attachment->>'fileName',255),
        left(v_attachment->>'declaredMimeType',200),left(v_attachment->>'detectedMimeType',200),
        (v_attachment->>'fileSize')::bigint,v_attachment->>'contentSha256',
        case when v_attachment->>'declaredMimeType'=v_attachment->>'detectedMimeType'
          then 'awaiting_validation' else 'rejected' end
      ) on conflict(email_message_id,content_sha256) do nothing;
    end loop;
  end if;
  insert into public.email_processing_jobs(user_id,email_message_id) values(p_verified_user_id,v_id)
  on conflict(email_message_id) do nothing;
  update public.email_connections set last_sync_at=now(),last_successful_sync_at=now(),last_error_code=null
  where id=p_connection_id and user_id=p_verified_user_id;
  return v_id;
end;$$;

create or replace function public.claim_email_processing_job(
  p_job_id uuid,p_verified_user_id uuid,p_worker text
) returns jsonb language plpgsql set search_path='' as $$
declare v_job public.email_processing_jobs;v_body text;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  update public.email_processing_jobs set status='processing',locked_at=now(),locked_by=left(p_worker,100),
    attempt_count=attempt_count+1
  where id=p_job_id and user_id=p_verified_user_id and status in ('pending','retry_wait')
    and available_at<=now()
  returning * into v_job;
  if v_job.id is null then return null;end if;
  select sanitized_text into v_body from private.email_message_bodies
  where email_message_id=v_job.email_message_id and user_id=p_verified_user_id and expires_at>now();
  return jsonb_build_object('id',v_job.id,'userId',v_job.user_id,'emailMessageId',v_job.email_message_id,
    'sanitizedText',v_body,'attemptCount',v_job.attempt_count);
end;$$;

create or replace function public.complete_email_processing_job(
  p_job_id uuid,p_verified_user_id uuid,p_worker text,p_extraction_type text,p_confidence numeric,
  p_status text,p_parsed_payload jsonb,p_source_excerpt text
) returns uuid language plpgsql set search_path='' as $$
declare v_job public.email_processing_jobs;v_extraction uuid;v_message public.email_messages;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  select * into v_job from public.email_processing_jobs
  where id=p_job_id and user_id=p_verified_user_id and status='processing' and locked_by=p_worker for update;
  if v_job.id is null then raise exception 'EMAIL_JOB_NOT_CLAIMED';end if;
  select * into v_message from public.email_messages where id=v_job.email_message_id and user_id=p_verified_user_id;
  insert into public.email_extractions(
    user_id,email_message_id,extraction_type,confidence,status,parsed_payload,source_excerpt
  ) values(
    p_verified_user_id,v_job.email_message_id,p_extraction_type,p_confidence,p_status,
    p_parsed_payload,left(p_source_excerpt,1200)
  ) on conflict(email_message_id,extraction_type) do update set
    confidence=excluded.confidence,status=excluded.status,parsed_payload=excluded.parsed_payload,
    source_excerpt=excluded.source_excerpt
  returning id into v_extraction;
  update public.email_messages set processing_status='processed',classification=p_extraction_type
  where id=v_job.email_message_id and user_id=p_verified_user_id;
  update public.email_processing_jobs set status='completed',completed_at=now(),locked_at=null,locked_by=null
  where id=p_job_id;
  insert into public.notifications(
    user_id,notification_type,title,body,related_entity_type,related_entity_id,idempotency_key,priority
  ) values(
    p_verified_user_id,
    case when p_extraction_type='exam' then 'email_exam_change'
      when p_extraction_type='assignment' then 'email_draft_waiting'
      else 'email_announcement_found' end,
    case when p_extraction_type='exam' then 'Sınav duyurusu incelenmeli'
      when p_extraction_type='assignment' then 'Ödev taslağı onay bekliyor'
      else 'Yeni akademik duyuru bulundu' end,
    left(v_message.subject,500),'email_extraction',v_extraction,
    'email-extraction:'||v_extraction,'normal'
  ) on conflict(user_id,idempotency_key) do nothing;
  return v_extraction;
end;$$;

create or replace function public.fail_email_processing_job(
  p_job_id uuid,p_verified_user_id uuid,p_worker text,p_error_code text,p_retry_after_seconds integer default 60
) returns void language plpgsql set search_path='' as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';end if;
  update public.email_processing_jobs set
    status=case when attempt_count<max_attempts then 'retry_wait' else 'failed' end,
    available_at=now()+make_interval(secs=>greatest(1,least(p_retry_after_seconds,86400))),
    last_error_code=left(p_error_code,100),locked_at=null,locked_by=null
  where id=p_job_id and user_id=p_verified_user_id and status='processing' and locked_by=p_worker;
end;$$;

create or replace function public.update_email_extraction(
  p_extraction_id uuid,p_parsed_payload jsonb
) returns void language plpgsql set search_path='' as $$
declare v_user uuid:=(select auth.uid());
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  if jsonb_typeof(p_parsed_payload)<>'object' or pg_column_size(p_parsed_payload)>16384
    then raise exception 'EMAIL_EXTRACTION_PAYLOAD_INVALID';end if;
  update public.email_extractions set parsed_payload=p_parsed_payload
  where id=p_extraction_id and user_id=v_user
    and status in ('draft','needs_clarification','awaiting_confirmation') and expires_at>now();
  if not found then raise exception 'EMAIL_EXTRACTION_NOT_EDITABLE';end if;
end;$$;

create or replace function public.confirm_email_extraction(p_extraction_id uuid)
returns jsonb language plpgsql set search_path='' as $$
declare v_user uuid:=(select auth.uid());v_row public.email_extractions;v_entity uuid;v_course uuid;
  v_title text;v_at timestamptz;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  select * into v_row from public.email_extractions
  where id=p_extraction_id and user_id=v_user for update;
  if v_row.id is null then raise exception 'EMAIL_EXTRACTION_NOT_FOUND';end if;
  if v_row.status='confirmed' then
    return jsonb_build_object('entityType',v_row.created_entity_type,'entityId',v_row.created_entity_id,'duplicate',true);
  end if;
  if v_row.status not in ('draft','awaiting_confirmation') or v_row.expires_at<=now()
    then raise exception 'EMAIL_EXTRACTION_NOT_CONFIRMABLE';end if;
  v_course=nullif(v_row.parsed_payload->>'courseId','')::uuid;
  if v_course is not null and not exists(select 1 from public.courses where id=v_course and user_id=v_user)
    then raise exception 'EMAIL_EXTRACTION_COURSE_INVALID';end if;
  v_title=btrim(coalesce(v_row.parsed_payload->>'title',''));
  if char_length(v_title) not between 1 and 300 then raise exception 'EMAIL_EXTRACTION_TITLE_INVALID';end if;
  if v_row.extraction_type='assignment' then
    v_at=nullif(v_row.parsed_payload->>'dueAt','')::timestamptz;
    insert into public.assignments(
      user_id,course_id,title,description,due_at,priority,estimated_minutes,status,source_type,source_reference
    ) values(
      v_user,v_course,v_title,left(v_row.parsed_payload->>'description',10000),v_at,
      case when v_row.parsed_payload->>'priority' in ('low','medium','high','urgent')
        then v_row.parsed_payload->>'priority' else 'medium' end,
      greatest(0,least(coalesce((v_row.parsed_payload->>'estimatedMinutes')::integer,60),100000)),
      'pending','email','email-extraction:'||v_row.id
    ) returning id into v_entity;
    update public.email_extractions set status='confirmed',created_entity_type='assignment',
      created_entity_id=v_entity,confirmed_at=now() where id=v_row.id;
  elsif v_row.extraction_type='exam' then
    if v_course is null then raise exception 'EMAIL_EXTRACTION_COURSE_REQUIRED';end if;
    v_at=nullif(v_row.parsed_payload->>'examAt','')::timestamptz;
    if v_at is null then raise exception 'EMAIL_EXTRACTION_DATETIME_REQUIRED';end if;
    insert into public.exams(user_id,course_id,exam_type,title,exam_at,location)
    values(v_user,v_course,
      case when v_row.parsed_payload->>'examType' in (
        'quiz','midterm','final','makeup','laboratory','presentation','project_evaluation','other'
      ) then v_row.parsed_payload->>'examType' else 'other' end,
      v_title,v_at,left(v_row.parsed_payload->>'location',200)
    ) returning id into v_entity;
    update public.email_extractions set status='confirmed',created_entity_type='exam',
      created_entity_id=v_entity,confirmed_at=now() where id=v_row.id;
  elsif v_row.extraction_type='schedule_change' then
    update public.email_extractions set status='confirmed',created_entity_type='schedule_change_proposal',
      confirmed_at=now() where id=v_row.id;
  else
    update public.email_extractions set status='confirmed',
      created_entity_type=case when v_row.extraction_type in ('announcement','document')
        then v_row.extraction_type else 'announcement' end,
      confirmed_at=now() where id=v_row.id;
  end if;
  return jsonb_build_object(
    'entityType',(select created_entity_type from public.email_extractions where id=v_row.id),
    'entityId',v_entity,'duplicate',false
  );
end;$$;

create or replace function public.reject_email_extraction(p_extraction_id uuid)
returns void language plpgsql set search_path='' as $$
declare v_user uuid:=(select auth.uid());
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  update public.email_extractions set status='rejected',rejected_at=now(),confirmation_token_hash=null
  where id=p_extraction_id and user_id=v_user
    and status in ('draft','needs_clarification','awaiting_confirmation');
  if not found then raise exception 'EMAIL_EXTRACTION_NOT_REJECTABLE';end if;
end;$$;

alter table public.notifications drop constraint notifications_type_allowed;
alter table public.notifications add constraint notifications_type_allowed check(notification_type in (
  'daily_summary','evening_review','assignment_reminder','exam_reminder','study_plan',
  'critical_integration_error','test','weekly_report_ready','academic_regression','attendance_risk',
  'goal_achieved','email_announcement_found','email_draft_waiting','email_exam_change',
  'email_reauthorization_required'
));
alter table public.notifications drop constraint notifications_entity_type_allowed;
alter table public.notifications add constraint notifications_entity_type_allowed check(
  related_entity_type is null or related_entity_type in (
    'assignment','exam','study_task','calendar_connection','weekly_report','academic_goal',
    'email_message','email_extraction','email_connection'
  )
);

insert into public.notification_templates(
  template_key,channel,subject_template,title_template,body_text_template,body_html_template
) values
('email_announcement_found','email','Yeni Akademik Duyuru','Yeni akademik duyuru bulundu','Güvenli biçimde analiz edilen yeni bir akademik duyuru var.','<h1>Yeni akademik duyuru</h1><p>Kaynak ve taslağı uygulamada inceleyin.</p>'),
('email_draft_waiting','email','Ödev Taslağı Onay Bekliyor','Ödev taslağı onay bekliyor','E-postadan çıkarılan taslak onayınız olmadan kaydedilmez.','<h1>Ödev taslağı</h1><p>Taslağı uygulamada inceleyip onaylayın veya reddedin.</p>'),
('email_exam_change','email','Sınav Duyurusu Algılandı','Sınav duyurusu incelenmeli','Sınavla ilgili bir değişiklik taslağı bulundu.','<h1>Sınav duyurusu</h1><p>Kaynağı ve tarih bilgisini doğrulayın.</p>'),
('email_reauthorization_required','email','E-posta Bağlantısı Yeniden Yetkilendirilmeli','E-posta bağlantısı yenilenmeli','E-posta bağlantısı için yeniden yetkilendirme gerekiyor.','<h1>Yeniden yetkilendirme</h1><p>E-posta bağlantınızı güvenli biçimde yenileyin.</p>'),
('email_announcement_found','push',null,'Yeni akademik duyuru','Kaynak ve taslağı uygulamada incele.',null),
('email_draft_waiting','push',null,'Ödev taslağı onay bekliyor','Onay verilmeden akademik kayıt oluşturulmaz.',null),
('email_exam_change','push',null,'Sınav duyurusu algılandı','Tarih ve ders bilgisini doğrula.',null),
('email_reauthorization_required','push',null,'E-posta bağlantısı yenilenmeli','Bağlantıyı ayarlardan yeniden yetkilendir.',null)
on conflict(template_key,channel,locale,version) do update set
  subject_template=excluded.subject_template,title_template=excluded.title_template,
  body_text_template=excluded.body_text_template,body_html_template=excluded.body_html_template;

revoke all on function public.create_mock_email_connection() from public,anon;
revoke all on function public.prepare_email_connection(uuid,text,text,text[]) from public,anon,authenticated;
revoke all on function public.issue_email_oauth_state(uuid,text,jsonb,text,timestamptz) from public,anon,authenticated;
revoke all on function public.consume_email_oauth_state(uuid,text) from public,anon,authenticated;
revoke all on function public.save_email_connection_secret(uuid,uuid,jsonb,integer,timestamptz) from public,anon,authenticated;
revoke all on function public.get_email_connection_secret(uuid,uuid) from public,anon,authenticated;
revoke all on function public.activate_email_connection(uuid,uuid,text,text[]) from public,anon,authenticated;
revoke all on function public.revoke_email_connection(uuid) from public,anon;
revoke all on function public.ingest_email_message(uuid,uuid,text,text,text,text,text,timestamptz,text,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.claim_email_processing_job(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.complete_email_processing_job(uuid,uuid,text,text,numeric,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.fail_email_processing_job(uuid,uuid,text,text,integer) from public,anon,authenticated;
revoke all on function public.update_email_extraction(uuid,jsonb) from public,anon;
revoke all on function public.confirm_email_extraction(uuid) from public,anon;
revoke all on function public.reject_email_extraction(uuid) from public,anon;

grant execute on function public.create_mock_email_connection(),
  public.revoke_email_connection(uuid),public.update_email_extraction(uuid,jsonb),
  public.confirm_email_extraction(uuid),public.reject_email_extraction(uuid) to authenticated;
grant execute on function public.prepare_email_connection(uuid,text,text,text[]),
  public.issue_email_oauth_state(uuid,text,jsonb,text,timestamptz),
  public.consume_email_oauth_state(uuid,text),
  public.save_email_connection_secret(uuid,uuid,jsonb,integer,timestamptz),
  public.get_email_connection_secret(uuid,uuid),
  public.activate_email_connection(uuid,uuid,text,text[]),
  public.ingest_email_message(uuid,uuid,text,text,text,text,text,timestamptz,text,text,text,jsonb),
  public.claim_email_processing_job(uuid,uuid,text),
  public.complete_email_processing_job(uuid,uuid,text,text,numeric,text,jsonb,text),
  public.fail_email_processing_job(uuid,uuid,text,text,integer) to service_role;
