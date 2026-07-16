begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token)
values
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000141','authenticated','authenticated','rag-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000142','authenticated','authenticated','rag-b@example.test','',now(),'{}','{}',now(),now(),'','','','');

insert into public.courses(id,user_id,name,code)
values('14000000-0000-0000-0000-000000000141','00000000-0000-0000-0000-000000000141','Algoritmalar','BLG301');
insert into public.documents(id,user_id,course_id,title,original_filename,storage_path,mime_type,file_extension,byte_size,sha256,status,page_count)
values
('14100000-0000-0000-0000-000000000141','00000000-0000-0000-0000-000000000141','14000000-0000-0000-0000-000000000141','Algoritma Notları','a.txt','a/a.txt','text/plain','txt',100,repeat('a',64),'ready',2),
('14100000-0000-0000-0000-000000000142','00000000-0000-0000-0000-000000000142',null,'Gizli Not','b.txt','b/b.txt','text/plain','txt',100,repeat('b',64),'ready',1);
insert into public.document_chunks(id,document_id,user_id,page_start,page_end,chunk_index,content,token_estimate,content_hash)
values
('14200000-0000-0000-0000-000000000141','14100000-0000-0000-0000-000000000141','00000000-0000-0000-0000-000000000141',1,1,0,'Dijkstra algoritması negatif olmayan kenar ağırlıklarıyla çalışır.',15,repeat('c',64)),
('14200000-0000-0000-0000-000000000143','14100000-0000-0000-0000-000000000141','00000000-0000-0000-0000-000000000141',2,2,1,'Karmaşıklık öncelik kuyruğu ile düşürülür.',10,repeat('d',64)),
('14200000-0000-0000-0000-000000000142','14100000-0000-0000-0000-000000000142','00000000-0000-0000-0000-000000000142',1,1,0,'Başka kullanıcıya ait çok gizli kaynak metni.',11,repeat('e',64));

select has_extension('vector','pgvector extension');
select has_table('public','embedding_profiles','embedding profiles');
select has_table('public','document_chunk_embeddings','chunk embeddings');
select has_table('public','embedding_jobs','embedding jobs');
select has_table('public','rag_conversations','rag conversations');
select has_table('public','rag_messages','rag messages');
select has_table('public','rag_message_citations','rag citations');
select has_table('public','rag_retrieval_logs','retrieval logs');
select is((select dimensions from public.embedding_profiles where is_active),1024,'active profile is 1024 dimensions');
select is((select distance_metric from public.embedding_profiles where is_active),'cosine','active profile uses cosine');
select ok((select col_description('public.document_chunks'::regclass,attnum) like 'FAZ14_FTS_CONFIG=%' from pg_attribute where attrelid='public.document_chunks'::regclass and attname='search_vector'),'FTS config recorded');
select has_index('public','document_chunks','document_chunks_search_vector_idx','GIN index exists');
select has_index('public','document_chunk_embeddings','document_chunk_embeddings_hnsw_idx','HNSW index exists');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.document_chunk_embeddings'::regclass),'embedding FORCE RLS');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.rag_conversations'::regclass),'conversation FORCE RLS');
select ok(not has_table_privilege('authenticated','public.document_chunk_embeddings','select'),'browser cannot read vectors');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000141',true);
select lives_ok($$select public.request_document_embedding('14100000-0000-0000-0000-000000000141','embed-a',32)$$,'embedding requested');
select lives_ok($$select public.request_document_embedding('14100000-0000-0000-0000-000000000141','embed-a',32)$$,'embedding request idempotent');
reset role;
select is((select count(*) from public.embedding_jobs where user_id='00000000-0000-0000-0000-000000000141'),1::bigint,'duplicate job prevented');

set local role service_role;
select throws_ok($$select public.claim_embedding_job((select id from public.embedding_jobs where idempotency_key='embed-a'),'00000000-0000-0000-0000-000000000142','worker')$$,'EMBEDDING_JOB_NOT_CLAIMABLE','service path requires matching user filter');
select lives_ok($$select public.claim_embedding_job((select id from public.embedding_jobs where idempotency_key='embed-a'),'00000000-0000-0000-0000-000000000141','worker')$$,'job claimed');
select throws_ok($bad$
  select public.complete_embedding_job(
    (select id from public.embedding_jobs where idempotency_key='embed-a'),
    '00000000-0000-0000-0000-000000000141',
    jsonb_build_array(jsonb_build_object('chunkId','14200000-0000-0000-0000-000000000141','embedding',jsonb_build_array(1,0)))
  )
$bad$,'INVALID_EMBEDDING_DIMENSIONS','invalid vector dimensions rejected');
select lives_ok($good$
  select public.complete_embedding_job(
    (select id from public.embedding_jobs where idempotency_key='embed-a'),
    '00000000-0000-0000-0000-000000000141',
    jsonb_build_array(
      jsonb_build_object('chunkId','14200000-0000-0000-0000-000000000141','embedding',(select jsonb_agg(case when i=1 then 1 else 0 end order by i) from generate_series(1,1024)i)),
      jsonb_build_object('chunkId','14200000-0000-0000-0000-000000000143','embedding',(select jsonb_agg(case when i=1 then 1 else 0 end order by i) from generate_series(1,1024)i))
    )
  )
$good$,'valid embedding batch stored');
select is((select count(*) from public.document_chunk_embeddings where user_id='00000000-0000-0000-0000-000000000141'),2::bigint,'two embeddings stored');
select throws_ok($dup$
  insert into public.document_chunk_embeddings(user_id,document_id,document_chunk_id,embedding_profile_id,embedding,content_sha256,status,embedded_at)
  select '00000000-0000-0000-0000-000000000141','14100000-0000-0000-0000-000000000141','14200000-0000-0000-0000-000000000141',id,
    ('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),repeat('c',64),'ready',now()
  from public.embedding_profiles where is_active
$dup$,'23505',null,'duplicate chunk/profile prevented');

insert into public.document_chunk_embeddings(user_id,document_id,document_chunk_id,embedding_profile_id,embedding,content_sha256,status,embedded_at)
select '00000000-0000-0000-0000-000000000142','14100000-0000-0000-0000-000000000142','14200000-0000-0000-0000-000000000142',id,
  ('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),repeat('e',64),'ready',now()
from public.embedding_profiles where is_active;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000141',true);
select is((select count(*) from public.search_document_chunks('Dijkstra',('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),'semantic',null,null,null,null,8,0)),2::bigint,'semantic search works');
select ok((select count(*) from public.search_document_chunks('Dijkstra',('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),'keyword',null,null,null,null,8,0))>=1,'keyword search works');
select ok((select count(*) from public.search_document_chunks('Dijkstra',('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),'hybrid',null,null,null,null,8,0))>=1,'hybrid ranking works');
select is((select count(*) from public.search_document_chunks('Dijkstra',('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),'hybrid',array['14100000-0000-0000-0000-000000000141']::uuid[],null,1,1,8,0)),1::bigint,'document and page filter works');
select is((select count(*) from public.search_document_chunks('Dijkstra',('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),'hybrid',null,'14000000-0000-0000-0000-000000000141',null,null,8,0)),2::bigint,'course filter works');
select is((select count(*) from public.search_document_chunks('gizli',('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),'hybrid',null,null,null,null,20,0) where document_id='14100000-0000-0000-0000-000000000142'),0::bigint,'other user chunk never returned');
reset role;

update public.document_chunks set content='Dijkstra içeriği güncellendi.',content_hash=repeat('f',64) where id='14200000-0000-0000-0000-000000000141';
select is((select status from public.document_chunk_embeddings where document_chunk_id='14200000-0000-0000-0000-000000000141'),'stale','content change marks embedding stale');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000141',true);
select lives_ok($$select public.create_rag_conversation('14000000-0000-0000-0000-000000000141','Dijkstra soruları')$$,'conversation created');
select is((select count(*) from public.rag_conversations),1::bigint,'owner sees own conversation');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000142',true);
select is((select count(*) from public.rag_conversations),0::bigint,'other user cannot see conversation');
reset role;

set local role service_role;
select throws_ok($invalid$
  select public.record_rag_exchange(
    '00000000-0000-0000-0000-000000000141',(select id from public.rag_conversations),'Soru','Yanıt','answered','mock',10,2,repeat('1',64),'hybrid',array['14100000-0000-0000-0000-000000000141']::uuid[],array['14200000-0000-0000-0000-000000000143']::uuid[],1,
    jsonb_build_array(jsonb_build_object('chunkId','14200000-0000-0000-0000-000000000141','pageNumber',1,'similarityScore',0.9))
  )
$invalid$,'CITATION_NOT_RETRIEVED','citation outside retrieval rejected');
select throws_ok($page$
  select public.record_rag_exchange(
    '00000000-0000-0000-0000-000000000141',(select id from public.rag_conversations),'Soru','Yanıt','answered','mock',10,2,repeat('2',64),'hybrid',array['14100000-0000-0000-0000-000000000141']::uuid[],array['14200000-0000-0000-0000-000000000143']::uuid[],1,
    jsonb_build_array(jsonb_build_object('chunkId','14200000-0000-0000-0000-000000000143','pageNumber',99,'similarityScore',0.9))
  )
$page$,'CITATION_PAGE_NOT_IN_CHUNK','fabricated page rejected');
select lives_ok($insufficient$
  select public.record_rag_exchange(
    '00000000-0000-0000-0000-000000000141',(select id from public.rag_conversations),'Bilinmeyen?','Bu bilgi seçili kaynaklarda bulunamadı.','insufficient_sources','mock',5,5,repeat('3',64),'hybrid','{}'::uuid[],'{}'::uuid[],1,'[]'::jsonb
  )
$insufficient$,'insufficient source stored without citations');
select lives_ok($valid$
  select public.record_rag_exchange(
    '00000000-0000-0000-0000-000000000141',(select id from public.rag_conversations),'Karmaşıklık?','Kaynağa göre öncelik kuyruğu kullanılır.','answered','mock',20,10,repeat('4',64),'hybrid',array['14100000-0000-0000-0000-000000000141']::uuid[],array['14200000-0000-0000-0000-000000000143']::uuid[],2,
    jsonb_build_array(jsonb_build_object('chunkId','14200000-0000-0000-0000-000000000143','pageNumber',2,'similarityScore',0.95))
  )
$valid$,'valid grounded answer stored');
select ok((select char_length(excerpt)<=1200 and user_id='00000000-0000-0000-0000-000000000141' from public.rag_message_citations limit 1),'excerpt bounded and owned');
reset role;

select ok(not has_function_privilege('authenticated','public.record_rag_exchange(uuid,uuid,text,text,text,text,integer,integer,text,text,uuid[],uuid[],integer,jsonb)','execute'),'browser cannot record AI output');
select lives_ok($perf$explain (costs off) select * from public.search_document_chunks_for_user('00000000-0000-0000-0000-000000000141','Dijkstra',('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),'hybrid',null,null,null,null,8,0)$perf$,'hybrid query performance smoke');
select ok((select count(*) from public.rag_retrieval_logs where query_sha256 ~ '^[a-f0-9]{64}$')=2,'only query hashes retained');
select hasnt_column('public','rag_messages','system_prompt','raw system prompt column absent');
select is((select count(*) from public.search_document_chunks_for_user('00000000-0000-0000-0000-000000000141','Dijkstra',('['||'1,'||repeat('0,',1022)||'0]')::extensions.vector(1024),'semantic',null,null,null,null,100,0)),1::bigint,'result limit capped and stale embedding excluded');

select * from finish();
rollback;
