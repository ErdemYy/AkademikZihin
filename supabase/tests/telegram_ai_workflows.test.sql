begin;

create extension if not exists pgtap with schema extensions;
select plan(50);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000c1','authenticated','authenticated','telegram-a@example.test','',now(),'{}','{}',now(),now(),'','','',''),
  ('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000d1','authenticated','authenticated','telegram-b@example.test','',now(),'{}','{}',now(),now(),'','','','');

insert into public.courses (id, user_id, name, code)
values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','Matematik I','MAT101');

select has_table('public', 'telegram_connections', 'telegram_connections table exists');
select has_table('public', 'telegram_link_tokens', 'telegram_link_tokens table exists');
select has_table('public', 'telegram_updates', 'telegram_updates table exists');
select has_table('public', 'telegram_pending_actions', 'telegram_pending_actions table exists');
select has_table('public', 'ai_interactions', 'ai_interactions table exists');
select has_function('public', 'issue_telegram_link_token', 'issue link RPC exists');
select has_function('public', 'claim_telegram_link_token', 'claim link RPC exists');
select has_function('public', 'confirm_telegram_connection', 'confirm link RPC exists');
select has_function('public', 'reject_telegram_connection', 'reject link RPC exists');
select has_function('public', 'revoke_telegram_connection', 'revoke link RPC exists');
select has_function('public', 'register_telegram_update', 'register update RPC exists');
select has_function('public', 'complete_telegram_update', 'complete update RPC exists');
select has_function('public', 'get_telegram_command_context', 'command context RPC exists');
select has_function('public', 'create_telegram_pending_action', 'create pending action RPC exists');
select has_function('public', 'resolve_telegram_pending_action', 'resolve pending action RPC exists');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.telegram_connections'::regclass), 'telegram_connections RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.telegram_link_tokens'::regclass), 'telegram_link_tokens RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.telegram_updates'::regclass), 'telegram_updates RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.telegram_pending_actions'::regclass), 'telegram_pending_actions RLS forced');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.ai_interactions'::regclass), 'ai_interactions RLS forced');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok($$select public.issue_telegram_link_token(encode(extensions.digest('fixture_link_token_000000000001','sha256'),'hex'), now() + interval '10 minutes')$$, 'authenticated user issues token');
reset role;
select is((select count(*) from public.telegram_link_tokens where token_hash like '%fixture_link_token%'), 0::bigint, 'raw token is not stored');

set local role service_role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select lives_ok($$select public.claim_telegram_link_token('fixture_link_token_000000000001', 700000001, 700000001, 'test_user_a', 'Test Kullanıcı A')$$, 'private chat claims one-time token');
reset role;
select is((select status from public.telegram_link_tokens where user_id='00000000-0000-0000-0000-0000000000c1'), 'claimed', 'token becomes claimed');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select is((select count(*) from public.telegram_connections), 1::bigint, 'owner sees pending connection');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
select is((select count(*) from public.telegram_connections), 0::bigint, 'other user cannot see pending connection');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select lives_ok($$select public.confirm_telegram_connection()$$, 'owner confirms pending connection');
reset role;
select is((select status from public.telegram_connections where user_id='00000000-0000-0000-0000-0000000000c1'), 'active', 'connection becomes active');

set local role service_role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select is((public.get_telegram_command_context(700000001)->>'linked')::boolean, true, 'active connection resolves command context');
select throws_ok($$select public.claim_telegram_link_token('fixture_link_token_000000000001',700000001,700000001,null,null)$$, 'LINK_TOKEN_USED', 'used token cannot be claimed again');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.issue_telegram_link_token(encode(extensions.digest('fixture_link_token_000000000002','sha256'),'hex'), now() + interval '10 minutes');
reset role;
set local role service_role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select throws_ok($$select public.claim_telegram_link_token('fixture_link_token_000000000002',700000002,-700000099,null,null)$$, 'PRIVATE_CHAT_REQUIRED', 'group chat cannot claim token');

select is((public.register_telegram_update(2001,'message',700000001,700000001,301,null)->>'accepted')::boolean, true, 'first update is accepted');
select is((public.register_telegram_update(2001,'message',700000001,700000001,301,null)->>'duplicate')::boolean, true, 'duplicate update is reported');
select is((select count(*) from public.telegram_updates where update_id=2001), 1::bigint, 'duplicate update has one row');

select lives_ok($$select public.create_telegram_pending_action(
  2001,700000001,700000001,'assignment',
  '{"courseId":"10000000-0000-0000-0000-000000000001","title":"Lineer cebir ödevi","description":"Bölüm 3","dueAt":"2026-07-17T15:00:00Z","priority":"high"}',
  'kurmaca kaynak mesaj','fixtureConfirmToken000000000001','fixtureRejectToken0000000000001',now()+interval '15 minutes',
  'openai','mock-structured-parser','1',10,20,30
)$$, 'pending assignment is created atomically');
select is((public.resolve_telegram_pending_action('fixtureConfirmToken000000000001',700000001,700000001,'confirm')->>'status'), 'confirmed', 'first confirm creates entity');
select is((select count(*) from public.assignments where source_reference='telegram-update:2001'), 1::bigint, 'assignment is inserted once');
select is((public.resolve_telegram_pending_action('fixtureConfirmToken000000000001',700000001,700000001,'confirm')->>'duplicate')::boolean, true, 'duplicate confirm returns prior result');
select is((select count(*) from public.assignments where source_reference='telegram-update:2001'), 1::bigint, 'duplicate confirm does not duplicate entity');

select public.register_telegram_update(2002,'callback_query',700000001,700000001,302,null);
select public.create_telegram_pending_action(
  2002,700000001,700000001,'exam',
  '{"courseId":"10000000-0000-0000-0000-000000000001","title":"Matematik sınavı","examAt":"2026-07-20T07:00:00Z","examType":"midterm","location":"B-204"}',
  repeat('a',64),'fixtureConfirmToken000000000002','fixtureRejectToken0000000000002',now()+interval '15 minutes',
  'openai','mock-structured-parser','1',10,20,30
);
select is((public.resolve_telegram_pending_action('fixtureRejectToken0000000000002',700000001,700000001,'reject')->>'status'), 'rejected', 'reject marks action rejected');
select is((public.resolve_telegram_pending_action('fixtureConfirmToken000000000002',700000001,700000001,'confirm')->>'status'), 'rejected', 'confirm after reject remains rejected');
select is((select count(*) from public.exams where title='Matematik sınavı'), 0::bigint, 'rejected exam is not created');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok($$select public.revoke_telegram_connection()$$, 'owner revokes connection');
reset role;
select is((select status from public.telegram_connections where user_id='00000000-0000-0000-0000-0000000000c1'), 'revoked', 'connection becomes revoked');

set local role service_role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select is((public.get_telegram_command_context(700000001)->>'linked')::boolean, false, 'revoked connection cannot access academic context');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok($$select * from public.telegram_updates$$, '42501');
select throws_ok($$insert into public.telegram_connections(user_id,telegram_user_id,telegram_chat_id) values ('00000000-0000-0000-0000-0000000000c1',9,9)$$, '42501');
reset role;
set local role anon;
select throws_ok($$select * from public.telegram_connections$$, '42501');
reset role;
select throws_ok($$insert into public.ai_interactions(user_id,provider,model,schema_version,source_text_hash,status) values ('00000000-0000-0000-0000-0000000000c1','x','m','1','bad','succeeded')$$, '23514');
select throws_ok($$insert into public.telegram_link_tokens(user_id,token_hash,expires_at) select user_id,token_hash,now()+interval '1 minute' from public.telegram_link_tokens limit 1$$, '23505');

select * from finish();
rollback;
