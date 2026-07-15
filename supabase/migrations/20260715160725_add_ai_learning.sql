-- FAZ 13: source-grounded learning artifacts and deterministic review.
create table public.ai_generation_jobs (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,document_id uuid not null,
 generation_type text not null,status text not null default 'pending',provider_mode text not null default 'mock',model_name text,
 schema_version text not null default '1',input_hash text not null,idempotency_key text not null,attempt_count int not null default 0,
 claimed_at timestamptz,claimed_by text,completed_at timestamptz,error_code text,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 constraint ai_jobs_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
 constraint ai_jobs_key unique(user_id,idempotency_key),constraint ai_jobs_type check(generation_type in ('summary','concepts','quiz','flashcards')),
 constraint ai_jobs_status check(status in ('pending','processing','completed','failed')),constraint ai_jobs_provider check(provider_mode in ('mock','openai','fallback')),
 constraint ai_jobs_hash check(input_hash~'^[a-f0-9]{64}$'),constraint ai_jobs_attempt check(attempt_count between 0 and 5),
 constraint ai_jobs_claim check((status='processing' and claimed_at is not null and claimed_by is not null) or status<>'processing')
); create index ai_jobs_claim_idx on public.ai_generation_jobs(created_at) where status in ('pending','failed');

create table public.document_summaries (
 id uuid primary key default gen_random_uuid(),document_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 summary_type text not null default 'concise',content text not null,source_pages int[] not null,provider_mode text not null,model_name text,schema_version text not null default '1',
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 constraint document_summaries_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
 constraint document_summaries_unique unique(document_id,summary_type),constraint document_summaries_type check(summary_type in ('concise','detailed','exam_review')),
 constraint document_summaries_content check(char_length(content) between 1 and 50000),constraint document_summaries_sources check(cardinality(source_pages) between 1 and 500 and source_pages[1]>=1),
 constraint document_summaries_provider check(provider_mode in ('mock','openai','fallback'))
);

create table public.concepts (
 id uuid primary key default gen_random_uuid(),document_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 name text not null,definition text not null,source_pages int[] not null,importance smallint not null default 3,created_at timestamptz not null default now(),
 constraint concepts_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
 constraint concepts_unique unique(document_id,name),constraint concepts_lengths check(char_length(name) between 1 and 200 and char_length(definition) between 1 and 4000),
 constraint concepts_importance check(importance between 1 and 5),constraint concepts_sources check(cardinality(source_pages) between 1 and 500)
);

create table public.quizzes (
 id uuid primary key default gen_random_uuid(),document_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 title text not null,quiz_type text not null default 'mixed',status text not null default 'ready',question_count int not null,
 provider_mode text not null default 'mock',model_name text,schema_version text not null default '1',created_at timestamptz not null default now(),
 constraint quizzes_id_user_unique unique(id,user_id),constraint quizzes_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
 constraint quizzes_type check(quiz_type in ('multiple_choice','true_false','short_answer','mixed')),constraint quizzes_status check(status in ('generating','ready','archived')),
 constraint quizzes_count check(question_count between 1 and 100),constraint quizzes_title check(char_length(title) between 1 and 300),constraint quizzes_provider check(provider_mode in ('mock','openai','fallback'))
);

create table public.questions (
 id uuid primary key default gen_random_uuid(),quiz_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 position int not null,question_type text not null,prompt text not null,options jsonb,correct_answer jsonb not null,explanation text not null,source_pages int[] not null,
 created_at timestamptz not null default now(),constraint questions_owner_fk foreign key(quiz_id,user_id) references public.quizzes(id,user_id) on delete cascade,
 constraint questions_position unique(quiz_id,position),constraint questions_type check(question_type in ('multiple_choice','true_false','short_answer')),
 constraint questions_options check((question_type='multiple_choice' and jsonb_typeof(options)='array' and jsonb_array_length(options) between 2 and 6) or question_type<>'multiple_choice'),
 constraint questions_content check(char_length(prompt) between 1 and 2000 and char_length(explanation) between 1 and 4000 and pg_column_size(correct_answer)<=4096),
 constraint questions_sources check(cardinality(source_pages) between 1 and 500)
);

create table public.attempts (
 id uuid primary key default gen_random_uuid(),quiz_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'in_progress',score numeric(6,2),correct_count int,started_at timestamptz not null default now(),submitted_at timestamptz,
 idempotency_key text not null,constraint attempts_id_user_unique unique(id,user_id),constraint attempts_owner_fk foreign key(quiz_id,user_id) references public.quizzes(id,user_id) on delete cascade,
 constraint attempts_key unique(user_id,idempotency_key),constraint attempts_status check(status in ('in_progress','submitted','abandoned')),
 constraint attempts_score check(score is null or score between 0 and 100),constraint attempts_submit check((status='submitted' and submitted_at is not null and score is not null) or status<>'submitted')
);

create table public.answers (
 id uuid primary key default gen_random_uuid(),attempt_id uuid not null,question_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 answer jsonb not null,is_correct boolean not null,answered_at timestamptz not null default now(),
 constraint answers_attempt_owner_fk foreign key(attempt_id,user_id) references public.attempts(id,user_id) on delete cascade,
 constraint answers_question_fk foreign key(question_id) references public.questions(id) on delete cascade,constraint answers_unique unique(attempt_id,question_id),constraint answers_size check(pg_column_size(answer)<=4096)
);

create table public.flashcards (
 id uuid primary key default gen_random_uuid(),document_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 front text not null,back text not null,source_pages int[] not null,ease_factor numeric(4,2) not null default 2.50,interval_days int not null default 0,repetition_count int not null default 0,
 due_at timestamptz not null default now(),last_reviewed_at timestamptz,version int not null default 1,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 constraint flashcards_id_user_unique unique(id,user_id),constraint flashcards_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
 constraint flashcards_content check(char_length(front) between 1 and 4000 and char_length(back) between 1 and 8000),constraint flashcards_sources check(cardinality(source_pages) between 1 and 500),
 constraint flashcards_sm2 check(ease_factor between 1.30 and 3.50 and interval_days between 0 and 36500 and repetition_count>=0 and version>0)
); create index flashcards_due_idx on public.flashcards(user_id,due_at);

create table public.flashcard_reviews (
 id uuid primary key default gen_random_uuid(),flashcard_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,
 quality smallint not null,previous_interval int not null,new_interval int not null,previous_ease numeric(4,2) not null,new_ease numeric(4,2) not null,
 idempotency_key text not null,reviewed_at timestamptz not null default now(),constraint flashcard_reviews_owner_fk foreign key(flashcard_id,user_id) references public.flashcards(id,user_id) on delete cascade,
 constraint flashcard_reviews_key unique(flashcard_id,idempotency_key),constraint flashcard_reviews_quality check(quality between 0 and 5)
);

create table public.learning_progress (
 user_id uuid not null references auth.users(id) on delete cascade,document_id uuid not null,quizzes_completed int not null default 0,
 best_quiz_score numeric(6,2),flashcards_due int not null default 0,flashcards_reviewed int not null default 0,last_activity_at timestamptz not null default now(),
 primary key(user_id,document_id),constraint learning_progress_owner_fk foreign key(document_id,user_id) references public.documents(id,user_id) on delete cascade,
 constraint learning_progress_valid check(quizzes_completed>=0 and flashcards_due>=0 and flashcards_reviewed>=0 and (best_quiz_score is null or best_quiz_score between 0 and 100))
);

create trigger ai_jobs_updated before update on public.ai_generation_jobs for each row execute function private.handle_updated_at();
create trigger summaries_updated before update on public.document_summaries for each row execute function private.handle_updated_at();
create trigger flashcards_updated before update on public.flashcards for each row execute function private.handle_updated_at();

create or replace function public.request_ai_generation(p_document_id uuid,p_generation_type text,p_idempotency_key text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v_id uuid;v_hash text;
begin if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
if (select count(*) from public.ai_generation_jobs where user_id=v_user and created_at>now()-interval '1 hour')>=20 then raise exception 'AI_RATE_LIMITED';end if;
select encode(extensions.digest(string_agg(content_hash,'' order by chunk_index),'sha256'),'hex') into v_hash from public.document_chunks where document_id=p_document_id and user_id=v_user;
if v_hash is null then raise exception 'DOCUMENT_NOT_READY';end if;
insert into public.ai_generation_jobs(user_id,document_id,generation_type,input_hash,idempotency_key) values(v_user,p_document_id,p_generation_type,v_hash,p_idempotency_key)
on conflict(user_id,idempotency_key) do update set idempotency_key=excluded.idempotency_key returning id into v_id;return v_id;end;$$;

create or replace function public.start_quiz_attempt(p_quiz_id uuid,p_idempotency_key text)
returns public.attempts language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v public.attempts;begin if not exists(select 1 from public.quizzes where id=p_quiz_id and user_id=v_user and status='ready') then raise exception 'QUIZ_NOT_FOUND';end if;
insert into public.attempts(quiz_id,user_id,idempotency_key) values(p_quiz_id,v_user,p_idempotency_key) on conflict(user_id,idempotency_key) do update set idempotency_key=excluded.idempotency_key returning * into v;return v;end;$$;

create or replace function public.get_quiz_questions(p_quiz_id uuid,p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare v_user uuid:=(select auth.uid());v_submitted bool;begin
select status='submitted' into v_submitted from public.attempts where id=p_attempt_id and quiz_id=p_quiz_id and user_id=v_user;
if v_submitted is null then raise exception 'ATTEMPT_NOT_FOUND';end if;
return(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'position',q.position,'type',q.question_type,'prompt',q.prompt,'options',q.options,'sourcePages',q.source_pages)||case when v_submitted then jsonb_build_object('correctAnswer',q.correct_answer,'explanation',q.explanation) else '{}'::jsonb end order by q.position),'[]'::jsonb) from public.questions q where q.quiz_id=p_quiz_id and q.user_id=v_user);end;$$;

create or replace function public.submit_quiz_attempt(p_attempt_id uuid,p_answers jsonb)
returns public.attempts language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v public.attempts;r record;n int:=0;c int:=0;provided jsonb;
begin if jsonb_typeof(p_answers)<>'object' or pg_column_size(p_answers)>65536 then raise exception 'INVALID_ANSWERS';end if;
select * into v from public.attempts where id=p_attempt_id and user_id=v_user for update;if v.id is null then raise exception 'ATTEMPT_NOT_FOUND';end if;if v.status='submitted' then return v;end if;
for r in select * from public.questions where quiz_id=v.quiz_id and user_id=v_user loop n:=n+1;provided:=p_answers->r.id::text;insert into public.answers(attempt_id,question_id,user_id,answer,is_correct) values(v.id,r.id,v_user,coalesce(provided,'null'::jsonb),coalesce(provided=r.correct_answer,false));if provided=r.correct_answer then c:=c+1;end if;end loop;
update public.attempts set status='submitted',score=case when n=0 then 0 else round(c::numeric/n*100,2) end,correct_count=c,submitted_at=now() where id=v.id returning * into v;
insert into public.learning_progress(user_id,document_id,quizzes_completed,best_quiz_score) select v_user,q.document_id,1,v.score from public.quizzes q where q.id=v.quiz_id on conflict(user_id,document_id) do update set quizzes_completed=public.learning_progress.quizzes_completed+1,best_quiz_score=greatest(public.learning_progress.best_quiz_score,excluded.best_quiz_score),last_activity_at=now();return v;end;$$;

create or replace function public.review_flashcard(p_flashcard_id uuid,p_expected_version int,p_quality smallint,p_idempotency_key text)
returns public.flashcards language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());v public.flashcards;new_ease numeric;new_interval int;new_rep int;
begin select * into v from public.flashcards where id=p_flashcard_id and user_id=v_user for update;if v.id is null then raise exception 'FLASHCARD_NOT_FOUND';end if;
if exists(select 1 from public.flashcard_reviews where flashcard_id=v.id and idempotency_key=p_idempotency_key) then return v;end if;if v.version<>p_expected_version then raise exception 'FLASHCARD_VERSION_CONFLICT';end if;
new_ease:=greatest(1.3,v.ease_factor+(0.1-(5-p_quality)*(0.08+(5-p_quality)*0.02)));if p_quality<3 then new_rep:=0;new_interval:=1;else new_rep:=v.repetition_count+1;new_interval:=case new_rep when 1 then 1 when 2 then 6 else greatest(1,round(v.interval_days*new_ease)::int) end;end if;
insert into public.flashcard_reviews(flashcard_id,user_id,quality,previous_interval,new_interval,previous_ease,new_ease,idempotency_key) values(v.id,v_user,p_quality,v.interval_days,new_interval,v.ease_factor,new_ease,p_idempotency_key);
update public.flashcards set ease_factor=new_ease,interval_days=new_interval,repetition_count=new_rep,due_at=now()+make_interval(days=>new_interval),last_reviewed_at=now(),version=version+1 where id=v.id returning * into v;return v;end;$$;

alter table public.ai_generation_jobs enable row level security;alter table public.document_summaries enable row level security;alter table public.concepts enable row level security;alter table public.quizzes enable row level security;alter table public.questions enable row level security;alter table public.attempts enable row level security;alter table public.answers enable row level security;alter table public.flashcards enable row level security;alter table public.flashcard_reviews enable row level security;alter table public.learning_progress enable row level security;
alter table public.ai_generation_jobs force row level security;alter table public.document_summaries force row level security;alter table public.concepts force row level security;alter table public.quizzes force row level security;alter table public.questions force row level security;alter table public.attempts force row level security;alter table public.answers force row level security;alter table public.flashcards force row level security;alter table public.flashcard_reviews force row level security;alter table public.learning_progress force row level security;
create policy ai_jobs_read on public.ai_generation_jobs for select to authenticated using((select auth.uid())=user_id);create policy summaries_read on public.document_summaries for select to authenticated using((select auth.uid())=user_id);create policy concepts_read on public.concepts for select to authenticated using((select auth.uid())=user_id);create policy quizzes_read on public.quizzes for select to authenticated using((select auth.uid())=user_id);create policy attempts_read on public.attempts for select to authenticated using((select auth.uid())=user_id);create policy answers_read on public.answers for select to authenticated using((select auth.uid())=user_id and exists(select 1 from public.attempts a where a.id=attempt_id and a.status='submitted'));create policy flashcards_read on public.flashcards for select to authenticated using((select auth.uid())=user_id);create policy reviews_read on public.flashcard_reviews for select to authenticated using((select auth.uid())=user_id);create policy progress_read on public.learning_progress for select to authenticated using((select auth.uid())=user_id);
revoke all on public.ai_generation_jobs,public.document_summaries,public.concepts,public.quizzes,public.questions,public.attempts,public.answers,public.flashcards,public.flashcard_reviews,public.learning_progress from public,anon,authenticated;
grant select on public.ai_generation_jobs,public.document_summaries,public.concepts,public.quizzes,public.attempts,public.answers,public.flashcards,public.flashcard_reviews,public.learning_progress to authenticated;
grant all on public.ai_generation_jobs,public.document_summaries,public.concepts,public.quizzes,public.questions,public.attempts,public.answers,public.flashcards,public.flashcard_reviews,public.learning_progress to service_role;
revoke all on function public.request_ai_generation(uuid,text,text),public.start_quiz_attempt(uuid,text),public.get_quiz_questions(uuid,uuid),public.submit_quiz_attempt(uuid,jsonb),public.review_flashcard(uuid,int,smallint,text) from public,anon;grant execute on function public.request_ai_generation(uuid,text,text),public.start_quiz_attempt(uuid,text),public.get_quiz_questions(uuid,uuid),public.submit_quiz_attempt(uuid,jsonb),public.review_flashcard(uuid,int,smallint,text) to authenticated;
