-- FAZ 12: private academic document ingestion and deterministic processing queue.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('academic-documents','academic-documents',false,26214400,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain','image/png','image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create table public.documents (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid, title text not null, original_filename text not null, storage_bucket text not null default 'academic-documents',
  storage_path text not null unique, mime_type text not null, file_extension text not null, byte_size bigint not null,
  sha256 text not null, page_count integer, status text not null default 'uploaded', error_code text,
  metadata jsonb not null default '{}'::jsonb, uploaded_at timestamptz not null default now(), processed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint documents_id_user_unique unique(id,user_id),
  constraint documents_course_owner_fk foreign key(course_id,user_id) references public.courses(id,user_id) on delete set null (course_id),
  constraint documents_bucket check(storage_bucket='academic-documents'),
  constraint documents_mime check(mime_type in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain','image/png','image/jpeg')),
  constraint documents_ext check(file_extension in ('pdf','docx','pptx','txt','png','jpg','jpeg')),
  constraint documents_size check(byte_size between 1 and 26214400),
  constraint documents_hash check(sha256 ~ '^[a-f0-9]{64}$'),
  constraint documents_pages check(page_count is null or page_count between 1 and 500),
  constraint documents_status check(status in ('uploaded','queued','processing','ready','failed')),
  constraint documents_names check(char_length(title) between 1 and 300 and char_length(original_filename) between 1 and 255 and original_filename !~ '[\\/]'),
  constraint documents_metadata check(jsonb_typeof(metadata)='object' and pg_column_size(metadata)<=16384),
  constraint documents_error check(error_code is null or char_length(error_code)<=100)
);
create index documents_owner_idx on public.documents(user_id,created_at desc);
create index documents_processing_idx on public.documents(status,created_at) where status in ('uploaded','queued','processing');

create table public.document_pages (
  id uuid primary key default gen_random_uuid(), document_id uuid not null, user_id uuid not null references auth.users(id) on delete cascade,
  page_number integer not null, content text not null, char_count integer not null, extraction_method text not null,
  created_at timestamptz not null default now(),
  constraint document_pages_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
  constraint document_pages_number unique(document_id,page_number),
  constraint document_pages_valid check(page_number between 1 and 500 and char_count=char_length(content) and char_count between 0 and 200000),
  constraint document_pages_method check(extraction_method in ('pdf_text','docx_xml','pptx_xml','plain_text','ocr_mock'))
);
create index document_pages_owner_idx on public.document_pages(user_id,document_id,page_number);

create table public.document_chunks (
  id uuid primary key default gen_random_uuid(), document_id uuid not null, user_id uuid not null references auth.users(id) on delete cascade,
  page_start integer not null, page_end integer not null, chunk_index integer not null, content text not null,
  token_estimate integer not null, content_hash text not null, created_at timestamptz not null default now(),
  constraint document_chunks_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
  constraint document_chunks_index unique(document_id,chunk_index),
  constraint document_chunks_pages check(page_start between 1 and 500 and page_end between page_start and 500),
  constraint document_chunks_tokens check(token_estimate between 1 and 4000),
  constraint document_chunks_hash check(content_hash ~ '^[a-f0-9]{64}$'),
  constraint document_chunks_content check(char_length(content) between 1 and 20000)
);
create index document_chunks_owner_idx on public.document_chunks(user_id,document_id,chunk_index);

create table public.document_processing_jobs (
  id uuid primary key default gen_random_uuid(), document_id uuid not null, user_id uuid not null references auth.users(id) on delete cascade,
  job_type text not null default 'extract', status text not null default 'pending', attempt_count integer not null default 0,
  idempotency_key text not null, claimed_at timestamptz, claimed_by text, completed_at timestamptz, error_code text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint document_jobs_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
  constraint document_jobs_key unique(user_id,idempotency_key),
  constraint document_jobs_type check(job_type in ('extract','retry','delete')),
  constraint document_jobs_status check(status in ('pending','processing','completed','failed')),
  constraint document_jobs_attempt check(attempt_count between 0 and 5),
  constraint document_jobs_claim check((status='processing' and claimed_at is not null and claimed_by is not null) or status<>'processing')
);
create index document_jobs_claim_idx on public.document_processing_jobs(created_at) where status in ('pending','failed');
create trigger documents_set_updated_at before update on public.documents for each row execute function private.handle_updated_at();
create trigger document_jobs_set_updated_at before update on public.document_processing_jobs for each row execute function private.handle_updated_at();

create or replace function public.register_own_document(p_id uuid,p_course_id uuid,p_title text,p_filename text,p_path text,p_mime text,p_extension text,p_size bigint,p_sha256 text)
returns public.documents language plpgsql security definer set search_path='' as $$
declare v_user uuid := (select auth.uid()); v public.documents;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if p_path<>v_user::text||'/'||p_id::text||'/'||p_filename then raise exception 'INVALID_DOCUMENT_PATH'; end if;
  if p_filename~'[\\/]' or p_filename~*'\.(html?|svg|js|exe|bat|cmd|ps1)$' then raise exception 'UNSAFE_DOCUMENT_NAME'; end if;
  insert into public.documents(id,user_id,course_id,title,original_filename,storage_path,mime_type,file_extension,byte_size,sha256,status)
  values(p_id,v_user,p_course_id,left(p_title,300),p_filename,p_path,p_mime,lower(p_extension),p_size,p_sha256,'queued') returning * into v;
  insert into public.document_processing_jobs(document_id,user_id,idempotency_key) values(v.id,v_user,'extract:'||v.id);
  return v;
end; $$;

create or replace function public.retry_own_document(p_document_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid := (select auth.uid()); n int;
begin
  update public.documents set status='queued',error_code=null where id=p_document_id and user_id=v_user and status='failed'; get diagnostics n=row_count;
  if n=1 then insert into public.document_processing_jobs(document_id,user_id,job_type,idempotency_key) values(p_document_id,v_user,'retry','retry:'||p_document_id||':'||extract(epoch from now())::bigint); end if; return n=1;
end; $$;

create or replace function public.delete_own_document(p_document_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid := (select auth.uid()); v_path text; n int;
begin
  select storage_path into v_path from public.documents where id=p_document_id and user_id=v_user for update;
  if v_path is null then return false; end if;
  delete from public.documents where id=p_document_id and user_id=v_user; get diagnostics n=row_count; return n=1;
end; $$;

alter table public.documents enable row level security; alter table public.document_pages enable row level security; alter table public.document_chunks enable row level security; alter table public.document_processing_jobs enable row level security;
alter table public.documents force row level security; alter table public.document_pages force row level security; alter table public.document_chunks force row level security; alter table public.document_processing_jobs force row level security;
create policy documents_select_own on public.documents for select to authenticated using((select auth.uid())=user_id);
create policy document_pages_select_own on public.document_pages for select to authenticated using((select auth.uid())=user_id);
create policy document_chunks_select_own on public.document_chunks for select to authenticated using((select auth.uid())=user_id);
create policy document_jobs_select_own on public.document_processing_jobs for select to authenticated using((select auth.uid())=user_id);
create policy academic_documents_insert_own on storage.objects for insert to authenticated with check(bucket_id='academic-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy academic_documents_select_own on storage.objects for select to authenticated using(bucket_id='academic-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
revoke all on public.documents,public.document_pages,public.document_chunks,public.document_processing_jobs from public,anon,authenticated;
grant select on public.documents,public.document_pages,public.document_chunks,public.document_processing_jobs to authenticated;
grant all on public.documents,public.document_pages,public.document_chunks,public.document_processing_jobs to service_role;
revoke all on function public.register_own_document(uuid,uuid,text,text,text,text,text,bigint,text),public.retry_own_document(uuid),public.delete_own_document(uuid) from public,anon;
grant execute on function public.register_own_document(uuid,uuid,text,text,text,text,text,bigint,text),public.retry_own_document(uuid),public.delete_own_document(uuid) to authenticated;
