-- FAZ 14: permission-aware embeddings, hybrid retrieval and source-grounded Q&A.
create extension if not exists vector with schema extensions;

create table public.embedding_profiles (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  model text not null,
  dimensions integer not null,
  distance_metric text not null default 'cosine',
  version text not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint embedding_profiles_identity_unique unique(provider, model, dimensions, version),
  constraint embedding_profiles_dimensions check(dimensions = 1024),
  constraint embedding_profiles_distance check(distance_metric = 'cosine'),
  constraint embedding_profiles_lengths check(
    char_length(provider) between 1 and 80 and
    char_length(model) between 1 and 120 and
    char_length(version) between 1 and 40
  )
);
create unique index embedding_profiles_one_active_idx
  on public.embedding_profiles ((is_active)) where is_active;

insert into public.embedding_profiles(provider, model, dimensions, distance_metric, version, is_active)
values ('mock', 'deterministic-hash-1024', 1024, 'cosine', '1', true);

alter table public.document_chunks
  add constraint document_chunks_id_user_unique unique(id, user_id);

do $migration$
declare
  v_config text := case
    when exists(select 1 from pg_catalog.pg_ts_config where cfgname = 'turkish') then 'turkish'
    else 'simple'
  end;
begin
  execute format(
    'alter table public.document_chunks add column search_vector tsvector generated always as (to_tsvector(%L::regconfig, content)) stored',
    v_config
  );
  execute format('comment on column public.document_chunks.search_vector is %L', 'FAZ14_FTS_CONFIG=' || v_config);
end;
$migration$;

create index document_chunks_search_vector_idx
  on public.document_chunks using gin(search_vector);

create table public.document_chunk_embeddings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null,
  document_chunk_id uuid not null,
  embedding_profile_id uuid not null references public.embedding_profiles(id) on delete restrict,
  embedding extensions.vector(1024) not null,
  content_sha256 text not null,
  status text not null default 'ready',
  embedded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint document_chunk_embeddings_chunk_owner_fk
    foreign key(document_chunk_id, user_id)
    references public.document_chunks(id, user_id) on delete cascade,
  constraint document_chunk_embeddings_document_owner_fk
    foreign key(document_id, user_id)
    references public.documents(id, user_id) on delete cascade,
  constraint document_chunk_embeddings_chunk_profile_unique
    unique(document_chunk_id, embedding_profile_id),
  constraint document_chunk_embeddings_hash check(content_sha256 ~ '^[a-f0-9]{64}$'),
  constraint document_chunk_embeddings_status check(status in ('ready', 'stale', 'failed')),
  constraint document_chunk_embeddings_embedded check(
    (status = 'ready' and embedded_at is not null) or status <> 'ready'
  )
);
create index document_chunk_embeddings_owner_document_idx
  on public.document_chunk_embeddings(user_id, document_id, status);
create index document_chunk_embeddings_hnsw_idx
  on public.document_chunk_embeddings using hnsw(embedding extensions.vector_cosine_ops)
  where status = 'ready';

create table public.embedding_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null,
  embedding_profile_id uuid not null references public.embedding_profiles(id) on delete restrict,
  status text not null default 'pending',
  idempotency_key text not null,
  attempt_count integer not null default 0,
  batch_size integer not null default 32,
  claimed_at timestamptz,
  claimed_by text,
  completed_at timestamptz,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint embedding_jobs_document_owner_fk
    foreign key(document_id, user_id) references public.documents(id, user_id) on delete cascade,
  constraint embedding_jobs_user_key_unique unique(user_id, idempotency_key),
  constraint embedding_jobs_status check(status in ('pending', 'processing', 'completed', 'failed')),
  constraint embedding_jobs_attempt check(attempt_count between 0 and 5),
  constraint embedding_jobs_batch check(batch_size between 1 and 100),
  constraint embedding_jobs_claim check(
    (status = 'processing' and claimed_at is not null and claimed_by is not null) or
    status <> 'processing'
  ),
  constraint embedding_jobs_lengths check(
    char_length(idempotency_key) between 1 and 200 and
    (claimed_by is null or char_length(claimed_by) <= 120) and
    (error_code is null or char_length(error_code) <= 100)
  )
);
create index embedding_jobs_claim_idx
  on public.embedding_jobs(user_id, created_at)
  where status in ('pending', 'failed');

create table public.rag_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rag_conversations_id_user_unique unique(id, user_id),
  constraint rag_conversations_course_owner_fk
    foreign key(course_id, user_id) references public.courses(id, user_id) on delete set null (course_id),
  constraint rag_conversations_title check(char_length(title) between 1 and 200)
);
create index rag_conversations_owner_updated_idx
  on public.rag_conversations(user_id, updated_at desc);

create table public.rag_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null,
  role text not null,
  content text not null,
  status text not null default 'answered',
  model text,
  input_token_count integer,
  output_token_count integer,
  created_at timestamptz not null default now(),
  constraint rag_messages_id_user_unique unique(id, user_id),
  constraint rag_messages_conversation_owner_fk
    foreign key(conversation_id, user_id)
    references public.rag_conversations(id, user_id) on delete cascade,
  constraint rag_messages_role check(role in ('user', 'assistant', 'system_notice')),
  constraint rag_messages_status check(status in ('pending', 'answered', 'insufficient_sources', 'refused', 'failed')),
  constraint rag_messages_content check(char_length(content) between 1 and 12000),
  constraint rag_messages_tokens check(
    (input_token_count is null or input_token_count between 0 and 100000) and
    (output_token_count is null or output_token_count between 0 and 100000)
  ),
  constraint rag_messages_model check(model is null or char_length(model) <= 120),
  constraint rag_messages_no_raw_system_prompt check(role <> 'system_notice' or char_length(content) <= 500)
);
create index rag_messages_conversation_created_idx
  on public.rag_messages(user_id, conversation_id, created_at);

create table public.rag_retrieval_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null,
  query_sha256 text not null,
  search_method text not null default 'hybrid',
  document_ids uuid[] not null default '{}',
  course_id uuid,
  result_chunk_ids uuid[] not null default '{}',
  result_count integer not null,
  duration_ms integer not null,
  created_at timestamptz not null default now(),
  constraint rag_retrieval_logs_conversation_owner_fk
    foreign key(conversation_id, user_id)
    references public.rag_conversations(id, user_id) on delete cascade,
  constraint rag_retrieval_logs_course_owner_fk
    foreign key(course_id, user_id) references public.courses(id, user_id) on delete set null (course_id),
  constraint rag_retrieval_logs_hash check(query_sha256 ~ '^[a-f0-9]{64}$'),
  constraint rag_retrieval_logs_method check(search_method in ('semantic', 'keyword', 'hybrid')),
  constraint rag_retrieval_logs_limits check(
    cardinality(document_ids) <= 20 and cardinality(result_chunk_ids) <= 20 and
    result_count = cardinality(result_chunk_ids) and duration_ms between 0 and 60000
  )
);
create index rag_retrieval_logs_owner_created_idx
  on public.rag_retrieval_logs(user_id, created_at desc);

create table public.rag_message_citations (
  assistant_message_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null,
  document_chunk_id uuid not null,
  page_number integer not null,
  citation_order integer not null,
  similarity_score numeric(8,7) not null,
  excerpt text not null,
  created_at timestamptz not null default now(),
  primary key(assistant_message_id, citation_order),
  constraint rag_citations_message_owner_fk
    foreign key(assistant_message_id, user_id)
    references public.rag_messages(id, user_id) on delete cascade,
  constraint rag_citations_document_owner_fk
    foreign key(document_id, user_id) references public.documents(id, user_id) on delete cascade,
  constraint rag_citations_chunk_owner_fk
    foreign key(document_chunk_id, user_id)
    references public.document_chunks(id, user_id) on delete cascade,
  constraint rag_citations_page check(page_number between 1 and 500),
  constraint rag_citations_order check(citation_order between 1 and 20),
  constraint rag_citations_similarity check(similarity_score between 0 and 1),
  constraint rag_citations_excerpt check(char_length(excerpt) between 1 and 1200)
);
create index rag_message_citations_chunk_idx
  on public.rag_message_citations(user_id, document_chunk_id);

create trigger document_chunk_embeddings_updated
  before update on public.document_chunk_embeddings
  for each row execute function private.handle_updated_at();
create trigger embedding_jobs_updated
  before update on public.embedding_jobs
  for each row execute function private.handle_updated_at();
create trigger rag_conversations_updated
  before update on public.rag_conversations
  for each row execute function private.handle_updated_at();

create or replace function private.mark_chunk_embedding_stale()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.content_hash is distinct from old.content_hash or new.content is distinct from old.content then
    update public.document_chunk_embeddings
      set status = 'stale', updated_at = now()
      where document_chunk_id = old.id and user_id = old.user_id and status = 'ready';
  end if;
  return new;
end;
$$;
create trigger document_chunks_mark_embedding_stale
  after update of content, content_hash on public.document_chunks
  for each row execute function private.mark_chunk_embedding_stale();

create or replace function public.request_document_embedding(
  p_document_id uuid,
  p_idempotency_key text,
  p_batch_size integer default 32
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_profile uuid;
  v_job uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if char_length(p_idempotency_key) not between 1 and 200 then raise exception 'INVALID_IDEMPOTENCY_KEY'; end if;
  if p_batch_size not between 1 and 100 then raise exception 'INVALID_BATCH_SIZE'; end if;
  if not exists(
    select 1 from public.documents d
    where d.id = p_document_id and d.user_id = v_user and d.status = 'ready'
  ) then raise exception 'DOCUMENT_NOT_READY'; end if;
  if not exists(
    select 1 from public.document_chunks c
    where c.document_id = p_document_id and c.user_id = v_user and char_length(btrim(c.content)) >= 8
  ) then raise exception 'NO_EMBEDDABLE_CHUNKS'; end if;
  select id into v_profile from public.embedding_profiles where is_active;
  if v_profile is null then raise exception 'NO_ACTIVE_EMBEDDING_PROFILE'; end if;
  insert into public.embedding_jobs(
    user_id, document_id, embedding_profile_id, idempotency_key, batch_size
  ) values(v_user, p_document_id, v_profile, p_idempotency_key, p_batch_size)
  on conflict(user_id, idempotency_key) do update
    set idempotency_key = excluded.idempotency_key
  returning id into v_job;
  return v_job;
end;
$$;

create or replace function public.claim_embedding_job(
  p_job_id uuid,
  p_verified_user_id uuid,
  p_worker_id text
) returns public.embedding_jobs
language plpgsql security invoker set search_path = '' as $$
declare v_job public.embedding_jobs;
begin
  if p_verified_user_id is null or char_length(p_worker_id) not between 1 and 120 then
    raise exception 'VERIFIED_USER_AND_WORKER_REQUIRED';
  end if;
  update public.embedding_jobs
    set status = 'processing', claimed_at = now(), claimed_by = p_worker_id,
        attempt_count = attempt_count + 1
    where id = p_job_id and user_id = p_verified_user_id
      and status in ('pending', 'failed') and attempt_count < 5
    returning * into v_job;
  if v_job.id is null then raise exception 'EMBEDDING_JOB_NOT_CLAIMABLE'; end if;
  return v_job;
end;
$$;

create or replace function public.complete_embedding_job(
  p_job_id uuid,
  p_verified_user_id uuid,
  p_embeddings jsonb
) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_job public.embedding_jobs;
  v_item jsonb;
  v_chunk public.document_chunks;
  v_count integer := 0;
  v_vector extensions.vector(1024);
begin
  if p_verified_user_id is null or jsonb_typeof(p_embeddings) <> 'array' or jsonb_array_length(p_embeddings) > 100 then
    raise exception 'INVALID_EMBEDDING_BATCH';
  end if;
  select * into v_job from public.embedding_jobs
    where id = p_job_id and user_id = p_verified_user_id and status = 'processing'
    for update;
  if v_job.id is null then raise exception 'EMBEDDING_JOB_NOT_PROCESSING'; end if;
  for v_item in select value from jsonb_array_elements(p_embeddings) loop
    if jsonb_typeof(v_item->'embedding') <> 'array' or jsonb_array_length(v_item->'embedding') <> 1024 then
      raise exception 'INVALID_EMBEDDING_DIMENSIONS';
    end if;
    select * into v_chunk from public.document_chunks
      where id = (v_item->>'chunkId')::uuid
        and user_id = p_verified_user_id and document_id = v_job.document_id;
    if v_chunk.id is null or char_length(btrim(v_chunk.content)) < 8 then
      raise exception 'INVALID_EMBEDDING_CHUNK';
    end if;
    v_vector := (v_item->'embedding')::text::extensions.vector(1024);
    insert into public.document_chunk_embeddings(
      user_id, document_id, document_chunk_id, embedding_profile_id,
      embedding, content_sha256, status, embedded_at
    ) values(
      p_verified_user_id, v_job.document_id, v_chunk.id, v_job.embedding_profile_id,
      v_vector, v_chunk.content_hash, 'ready', now()
    ) on conflict(document_chunk_id, embedding_profile_id) do update
      set embedding = excluded.embedding, content_sha256 = excluded.content_sha256,
          status = 'ready', embedded_at = now(), updated_at = now()
      where public.document_chunk_embeddings.user_id = p_verified_user_id;
    v_count := v_count + 1;
  end loop;
  update public.embedding_jobs
    set status = case when exists(
          select 1 from public.document_chunks c
          where c.document_id = v_job.document_id and c.user_id = p_verified_user_id
            and char_length(btrim(c.content)) >= 8
            and not exists(
              select 1 from public.document_chunk_embeddings e
              where e.document_chunk_id = c.id and e.user_id = p_verified_user_id
                and e.embedding_profile_id = v_job.embedding_profile_id
                and e.status = 'ready' and e.content_sha256 = c.content_hash
            )
        ) then 'processing' else 'completed' end,
        completed_at = case when exists(
          select 1 from public.document_chunks c
          where c.document_id = v_job.document_id and c.user_id = p_verified_user_id
            and char_length(btrim(c.content)) >= 8
            and not exists(
              select 1 from public.document_chunk_embeddings e
              where e.document_chunk_id = c.id and e.user_id = p_verified_user_id
                and e.embedding_profile_id = v_job.embedding_profile_id
                and e.status = 'ready' and e.content_sha256 = c.content_hash
            )
        ) then null else now() end,
        error_code = null
    where id = v_job.id and user_id = p_verified_user_id;
  return v_count;
end;
$$;

create or replace function public.fail_embedding_job(
  p_job_id uuid,
  p_verified_user_id uuid,
  p_error_code text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if p_verified_user_id is null then raise exception 'VERIFIED_USER_REQUIRED'; end if;
  update public.embedding_jobs set status = 'failed', error_code = left(p_error_code, 100)
    where id = p_job_id and user_id = p_verified_user_id and status = 'processing';
  return found;
end;
$$;

create or replace function private.search_document_chunks_core(
  p_user_id uuid,
  p_query_text text,
  p_query_embedding extensions.vector(1024),
  p_search_method text default 'hybrid',
  p_document_ids uuid[] default null,
  p_course_id uuid default null,
  p_page_from integer default null,
  p_page_to integer default null,
  p_match_count integer default 8,
  p_similarity_threshold double precision default 0.20
) returns table(
  chunk_id uuid,
  document_id uuid,
  document_title text,
  page_start integer,
  page_end integer,
  content text,
  similarity_score double precision,
  keyword_score double precision,
  combined_score double precision
) language plpgsql security definer set search_path = '' stable as $$
declare
  v_limit integer := least(greatest(coalesce(p_match_count, 8), 1), 20);
  v_config regconfig := case
    when exists(select 1 from pg_catalog.pg_ts_config where cfgname = 'turkish')
      then 'turkish'::regconfig else 'simple'::regconfig end;
begin
  if p_user_id is null then raise exception 'USER_FILTER_REQUIRED'; end if;
  if p_search_method not in ('semantic', 'keyword', 'hybrid') then raise exception 'INVALID_SEARCH_METHOD'; end if;
  if char_length(btrim(p_query_text)) not between 2 and 2000 then raise exception 'INVALID_QUERY'; end if;
  if cardinality(coalesce(p_document_ids, '{}'::uuid[])) > 20 then raise exception 'TOO_MANY_DOCUMENTS'; end if;
  if p_similarity_threshold not between 0 and 1 then raise exception 'INVALID_SIMILARITY_THRESHOLD'; end if;
  return query
  with eligible as materialized (
    select c.id, c.document_id, d.title, c.page_start, c.page_end, c.content,
           c.search_vector, e.embedding
    from public.document_chunks c
    join public.documents d on d.id = c.document_id and d.user_id = c.user_id
    left join public.document_chunk_embeddings e
      on e.document_chunk_id = c.id and e.user_id = c.user_id and e.status = 'ready'
     and e.content_sha256 = c.content_hash
     and e.embedding_profile_id = (select ep.id from public.embedding_profiles ep where ep.is_active)
    where c.user_id = p_user_id
      and (p_document_ids is null or c.document_id = any(p_document_ids))
      and (p_course_id is null or d.course_id = p_course_id)
      and (p_page_from is null or c.page_end >= p_page_from)
      and (p_page_to is null or c.page_start <= p_page_to)
  ),
  semantic as (
    select e.id, 1 - (e.embedding operator(extensions.<=>) p_query_embedding) as score,
           row_number() over(order by e.embedding operator(extensions.<=>) p_query_embedding) as rank_ix
    from eligible e
    where p_search_method in ('semantic', 'hybrid') and e.embedding is not null
      and 1 - (e.embedding operator(extensions.<=>) p_query_embedding) >= p_similarity_threshold
    order by e.embedding operator(extensions.<=>) p_query_embedding
    limit v_limit * 3
  ),
  keyword as (
    select e.id, ts_rank_cd(e.search_vector, websearch_to_tsquery(v_config, p_query_text))::double precision as score,
           row_number() over(
             order by ts_rank_cd(e.search_vector, websearch_to_tsquery(v_config, p_query_text)) desc
           ) as rank_ix
    from eligible e
    where p_search_method in ('keyword', 'hybrid')
      and e.search_vector @@ websearch_to_tsquery(v_config, p_query_text)
    order by score desc
    limit v_limit * 3
  ),
  fused as (
    select coalesce(s.id, k.id) id, s.score semantic_score, k.score keyword_score,
      case p_search_method
        when 'semantic' then coalesce(s.score, 0)
        when 'keyword' then coalesce(k.score, 0)
        else coalesce(1.0 / (50 + s.rank_ix), 0) + coalesce(1.0 / (50 + k.rank_ix), 0)
      end combined_score
    from semantic s full join keyword k on k.id = s.id
  )
  select e.id, e.document_id, e.title, e.page_start, e.page_end, e.content,
         coalesce(f.semantic_score, 0)::double precision,
         coalesce(f.keyword_score, 0)::double precision,
         f.combined_score::double precision
  from fused f join eligible e on e.id = f.id
  order by f.combined_score desc, e.id
  limit v_limit;
end;
$$;

create or replace function public.search_document_chunks(
  p_query_text text,
  p_query_embedding extensions.vector(1024),
  p_search_method text default 'hybrid',
  p_document_ids uuid[] default null,
  p_course_id uuid default null,
  p_page_from integer default null,
  p_page_to integer default null,
  p_match_count integer default 8,
  p_similarity_threshold double precision default 0.20
) returns table(
  chunk_id uuid, document_id uuid, document_title text, page_start integer, page_end integer,
  content text, similarity_score double precision, keyword_score double precision, combined_score double precision
) language sql security definer set search_path = '' stable as $$
  select * from private.search_document_chunks_core(
    (select auth.uid()), p_query_text, p_query_embedding, p_search_method, p_document_ids,
    p_course_id, p_page_from, p_page_to, p_match_count, p_similarity_threshold
  );
$$;

create or replace function public.search_document_chunks_for_user(
  p_verified_user_id uuid,
  p_query_text text,
  p_query_embedding extensions.vector(1024),
  p_search_method text default 'hybrid',
  p_document_ids uuid[] default null,
  p_course_id uuid default null,
  p_page_from integer default null,
  p_page_to integer default null,
  p_match_count integer default 8,
  p_similarity_threshold double precision default 0.20
) returns table(
  chunk_id uuid, document_id uuid, document_title text, page_start integer, page_end integer,
  content text, similarity_score double precision, keyword_score double precision, combined_score double precision
) language sql security invoker set search_path = '' stable as $$
  select * from private.search_document_chunks_core(
    p_verified_user_id, p_query_text, p_query_embedding, p_search_method, p_document_ids,
    p_course_id, p_page_from, p_page_to, p_match_count, p_similarity_threshold
  );
$$;

create or replace function public.create_rag_conversation(
  p_course_id uuid,
  p_title text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_id uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  insert into public.rag_conversations(user_id, course_id, title)
  values(v_user, p_course_id, left(btrim(p_title), 200)) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.record_rag_exchange(
  p_verified_user_id uuid,
  p_conversation_id uuid,
  p_question text,
  p_answer text,
  p_answer_status text,
  p_model text,
  p_input_token_count integer,
  p_output_token_count integer,
  p_query_sha256 text,
  p_search_method text,
  p_document_ids uuid[],
  p_result_chunk_ids uuid[],
  p_duration_ms integer,
  p_citations jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_conversation public.rag_conversations;
  v_assistant_id uuid;
  v_citation jsonb;
  v_chunk public.document_chunks;
  v_order integer := 0;
  v_score numeric;
begin
  if p_verified_user_id is null then raise exception 'VERIFIED_USER_REQUIRED'; end if;
  if char_length(btrim(p_question)) not between 2 and 2000 or char_length(p_answer) not between 1 and 12000 then
    raise exception 'INVALID_RAG_CONTENT';
  end if;
  if p_answer_status not in ('answered', 'insufficient_sources', 'refused', 'failed') then
    raise exception 'INVALID_ANSWER_STATUS';
  end if;
  if jsonb_typeof(p_citations) <> 'array' or jsonb_array_length(p_citations) > 20 then
    raise exception 'INVALID_CITATIONS';
  end if;
  if p_answer_status = 'answered' and jsonb_array_length(p_citations) = 0 then
    raise exception 'ANSWER_REQUIRES_CITATION';
  end if;
  if p_answer_status <> 'answered' and jsonb_array_length(p_citations) > 0 then
    raise exception 'NON_ANSWER_CANNOT_HAVE_CITATIONS';
  end if;
  select * into v_conversation from public.rag_conversations
    where id = p_conversation_id and user_id = p_verified_user_id for update;
  if v_conversation.id is null then raise exception 'CONVERSATION_NOT_FOUND'; end if;
  insert into public.rag_retrieval_logs(
    user_id, conversation_id, query_sha256, search_method, document_ids, course_id,
    result_chunk_ids, result_count, duration_ms
  ) values(
    p_verified_user_id, p_conversation_id, p_query_sha256, p_search_method,
    coalesce(p_document_ids, '{}'), v_conversation.course_id, coalesce(p_result_chunk_ids, '{}'),
    cardinality(coalesce(p_result_chunk_ids, '{}')), p_duration_ms
  );
  insert into public.rag_messages(user_id, conversation_id, role, content, status)
    values(p_verified_user_id, p_conversation_id, 'user', btrim(p_question), 'answered');
  insert into public.rag_messages(
    user_id, conversation_id, role, content, status, model, input_token_count, output_token_count
  ) values(
    p_verified_user_id, p_conversation_id, 'assistant', p_answer, p_answer_status,
    left(p_model, 120), p_input_token_count, p_output_token_count
  ) returning id into v_assistant_id;
  for v_citation in select value from jsonb_array_elements(p_citations) loop
    v_order := v_order + 1;
    if not ((v_citation->>'chunkId')::uuid = any(coalesce(p_result_chunk_ids, '{}'))) then
      raise exception 'CITATION_NOT_RETRIEVED';
    end if;
    select * into v_chunk from public.document_chunks
      where id = (v_citation->>'chunkId')::uuid and user_id = p_verified_user_id;
    if v_chunk.id is null then raise exception 'CITATION_NOT_OWNED'; end if;
    if (v_citation->>'pageNumber')::integer not between v_chunk.page_start and v_chunk.page_end then
      raise exception 'CITATION_PAGE_NOT_IN_CHUNK';
    end if;
    v_score := coalesce((v_citation->>'similarityScore')::numeric, 0);
    insert into public.rag_message_citations(
      assistant_message_id, user_id, document_id, document_chunk_id, page_number,
      citation_order, similarity_score, excerpt
    ) values(
      v_assistant_id, p_verified_user_id, v_chunk.document_id, v_chunk.id,
      (v_citation->>'pageNumber')::integer, v_order, v_score,
      left(v_chunk.content, 1200)
    );
  end loop;
  update public.rag_conversations set updated_at = now() where id = v_conversation.id;
  return v_assistant_id;
end;
$$;

alter table public.embedding_profiles enable row level security;
alter table public.document_chunk_embeddings enable row level security;
alter table public.embedding_jobs enable row level security;
alter table public.rag_conversations enable row level security;
alter table public.rag_messages enable row level security;
alter table public.rag_message_citations enable row level security;
alter table public.rag_retrieval_logs enable row level security;
alter table public.embedding_profiles force row level security;
alter table public.document_chunk_embeddings force row level security;
alter table public.embedding_jobs force row level security;
alter table public.rag_conversations force row level security;
alter table public.rag_messages force row level security;
alter table public.rag_message_citations force row level security;
alter table public.rag_retrieval_logs force row level security;

create policy embedding_profiles_read_active on public.embedding_profiles
  for select to authenticated using(is_active);
create policy embedding_jobs_read_own on public.embedding_jobs
  for select to authenticated using((select auth.uid()) = user_id);
create policy rag_conversations_read_own on public.rag_conversations
  for select to authenticated using((select auth.uid()) = user_id);
create policy rag_messages_read_own on public.rag_messages
  for select to authenticated using((select auth.uid()) = user_id);
create policy rag_citations_read_own on public.rag_message_citations
  for select to authenticated using((select auth.uid()) = user_id);
create policy rag_retrieval_logs_read_own on public.rag_retrieval_logs
  for select to authenticated using((select auth.uid()) = user_id);

revoke all on table public.embedding_profiles, public.document_chunk_embeddings,
  public.embedding_jobs, public.rag_conversations, public.rag_messages,
  public.rag_message_citations, public.rag_retrieval_logs from public, anon, authenticated;
grant select on table public.embedding_profiles, public.embedding_jobs, public.rag_conversations,
  public.rag_messages, public.rag_message_citations, public.rag_retrieval_logs to authenticated;
grant all on table public.embedding_profiles, public.document_chunk_embeddings, public.embedding_jobs,
  public.rag_conversations, public.rag_messages, public.rag_message_citations,
  public.rag_retrieval_logs to service_role;

revoke all on function private.mark_chunk_embedding_stale(),
  private.search_document_chunks_core(uuid,text,extensions.vector,text,uuid[],uuid,integer,integer,integer,double precision)
  from public, anon, authenticated, service_role;
grant execute on function private.search_document_chunks_core(uuid,text,extensions.vector,text,uuid[],uuid,integer,integer,integer,double precision)
  to service_role;
revoke all on function public.request_document_embedding(uuid,text,integer),
  public.search_document_chunks(text,extensions.vector,text,uuid[],uuid,integer,integer,integer,double precision),
  public.create_rag_conversation(uuid,text) from public, anon;
grant execute on function public.request_document_embedding(uuid,text,integer),
  public.search_document_chunks(text,extensions.vector,text,uuid[],uuid,integer,integer,integer,double precision),
  public.create_rag_conversation(uuid,text) to authenticated;
revoke all on function public.claim_embedding_job(uuid,uuid,text),
  public.complete_embedding_job(uuid,uuid,jsonb), public.fail_embedding_job(uuid,uuid,text),
  public.search_document_chunks_for_user(uuid,text,extensions.vector,text,uuid[],uuid,integer,integer,integer,double precision),
  public.record_rag_exchange(uuid,uuid,text,text,text,text,integer,integer,text,text,uuid[],uuid[],integer,jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_embedding_job(uuid,uuid,text),
  public.complete_embedding_job(uuid,uuid,jsonb), public.fail_embedding_job(uuid,uuid,text),
  public.search_document_chunks_for_user(uuid,text,extensions.vector,text,uuid[],uuid,integer,integer,integer,double precision),
  public.record_rag_exchange(uuid,uuid,text,text,text,text,integer,integer,text,text,uuid[],uuid[],integer,jsonb)
  to service_role;
