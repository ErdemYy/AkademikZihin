begin;

create extension if not exists pgtap with schema extensions;

select plan(35);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-0000-0000-0000000000d1',
  'authenticated', 'authenticated', 'automation-user@example.test', '', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), '', '', '', ''
);

select has_table('public', 'automation_requests', 'automation_requests tablosu vardır');
select has_table('public', 'workflow_logs', 'workflow_logs tablosu vardır');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.automation_requests'::regclass),
  'automation_requests RLS etkindir'
);
select ok(
  (select relforcerowsecurity from pg_class where oid = 'public.automation_requests'::regclass),
  'automation_requests RLS zorlanır'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.workflow_logs'::regclass),
  'workflow_logs RLS etkindir'
);
select ok(
  (select relforcerowsecurity from pg_class where oid = 'public.workflow_logs'::regclass),
  'workflow_logs RLS zorlanır'
);

select ok(not has_table_privilege('anon', 'public.automation_requests', 'select'), 'anon request okuyamaz');
select ok(not has_table_privilege('anon', 'public.automation_requests', 'insert'), 'anon request yazamaz');
select ok(not has_table_privilege('authenticated', 'public.automation_requests', 'select'), 'authenticated request okuyamaz');
select ok(not has_table_privilege('authenticated', 'public.automation_requests', 'insert'), 'authenticated request yazamaz');
select ok(not has_table_privilege('anon', 'public.workflow_logs', 'select'), 'anon log okuyamaz');
select ok(not has_table_privilege('anon', 'public.workflow_logs', 'insert'), 'anon log yazamaz');
select ok(not has_table_privilege('authenticated', 'public.workflow_logs', 'select'), 'authenticated log okuyamaz');
select ok(not has_table_privilege('authenticated', 'public.workflow_logs', 'insert'), 'authenticated log yazamaz');

select ok(
  not has_function_privilege(
    'anon',
    'public.register_automation_request(uuid,text,text,uuid,uuid,text,uuid,text,timestamptz)',
    'execute'
  ),
  'anon register fonksiyonunu çağıramaz'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.register_automation_request(uuid,text,text,uuid,uuid,text,uuid,text,timestamptz)',
    'execute'
  ),
  'authenticated register fonksiyonunu çağıramaz'
);
select ok(
  not has_function_privilege('anon', 'public.append_workflow_log(uuid,text,text,text,uuid,uuid,text,text,timestamptz,timestamptz,integer,text,text,text,jsonb)', 'execute'),
  'anon log fonksiyonunu çağıramaz'
);
select ok(
  not has_function_privilege('authenticated', 'public.append_workflow_log(uuid,text,text,text,uuid,uuid,text,text,timestamptz,timestamptz,integer,text,text,text,jsonb)', 'execute'),
  'authenticated log fonksiyonunu çağıramaz'
);

select has_index('public', 'automation_requests', 'automation_requests_request_id_unique', 'request ID unique indeksi vardır');
select has_index('public', 'automation_requests', 'automation_requests_nonce_unique', 'nonce unique indeksi vardır');
select has_index('public', 'automation_requests', 'automation_requests_workflow_idempotency_unique', 'idempotency unique indeksi vardır');
select has_index('public', 'automation_requests', 'automation_requests_expires_at_idx', 'expiry indeksi vardır');
select has_index('public', 'workflow_logs', 'workflow_logs_status_created_idx', 'log status indeksi vardır');
select has_index('public', 'workflow_logs', 'workflow_logs_correlation_id_idx', 'log correlation indeksi vardır');

select is(
  public.register_automation_request(
    '00000000-0000-0000-0000-0000000000d1', 'WF-00', 'integration.ping',
    '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    'integration.ping:test:first', '20000000-0000-4000-8000-000000000001',
    repeat('a', 64), now() + interval '2 minutes'
  ) ->> 'action',
  'created',
  'ilk request atomik oluşturulur'
);
select is(
  public.register_automation_request(
    '00000000-0000-0000-0000-0000000000d1', 'WF-00', 'integration.ping',
    '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
    'integration.ping:test:first', '20000000-0000-4000-8000-000000000002',
    repeat('a', 64), now() + interval '2 minutes'
  ) ->> 'action',
  'duplicate',
  'aynı key ve hash duplicate olur'
);
select is(
  public.register_automation_request(
    '00000000-0000-0000-0000-0000000000d1', 'WF-00', 'integration.ping',
    '10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003',
    'integration.ping:test:first', '20000000-0000-4000-8000-000000000003',
    repeat('b', 64), now() + interval '2 minutes'
  ) ->> 'action',
  'conflict',
  'aynı key ve farklı hash conflict olur'
);
select is(
  public.register_automation_request(
    '00000000-0000-0000-0000-0000000000d1', 'WF-00', 'integration.ping',
    '10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004',
    'integration.ping:test:second', '20000000-0000-4000-8000-000000000001',
    repeat('a', 64), now() + interval '2 minutes'
  ) ->> 'action',
  'replay',
  'kullanılmış nonce replay olarak reddedilir'
);
select ok(
  public.complete_automation_request(
    '10000000-0000-4000-8000-000000000001', 200,
    '{"ok":true,"schemaVersion":"1"}'::jsonb
  ),
  'request tamamlanır'
);
select is(
  (select status from public.automation_requests where request_id = '10000000-0000-4000-8000-000000000001'),
  'succeeded',
  'tamamlanan request succeeded olur'
);

select throws_ok(
  $$insert into public.automation_requests (
      user_id, workflow_name, operation, request_id, correlation_id, idempotency_key,
      nonce, payload_sha256, status, expires_at
    ) values (
      '00000000-0000-0000-0000-0000000000d1', 'WF-00', 'integration.ping',
      '10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000010',
      'integration.ping:test:invalid-status', '20000000-0000-4000-8000-000000000010',
      repeat('c', 64), 'invalid', now() + interval '1 minute'
    )$$,
  '23514',
  null,
  'geçersiz request status reddedilir'
);
select throws_ok(
  $$insert into public.automation_requests (
      user_id, workflow_name, operation, request_id, correlation_id, idempotency_key,
      nonce, payload_sha256, status, received_at, expires_at
    ) values (
      '00000000-0000-0000-0000-0000000000d1', 'WF-00', 'integration.ping',
      '10000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000011',
      'integration.ping:test:expiry', '20000000-0000-4000-8000-000000000011',
      repeat('d', 64), 'received', now(), now() - interval '1 second'
    )$$,
  '23514',
  null,
  'geçersiz expiry sırası reddedilir'
);
select throws_ok(
  $$insert into public.workflow_logs (workflow_name, status, duration_ms) values ('WF-00', 'failed', -1)$$,
  '23514',
  null,
  'negatif duration reddedilir'
);
select throws_ok(
  $$insert into public.workflow_logs (workflow_name, status) values ('WF-00', 'invalid')$$,
  '23514',
  null,
  'geçersiz log status reddedilir'
);
select lives_ok(
  $$select public.append_workflow_log(
    '00000000-0000-0000-0000-0000000000d1', 'WF-00', '1.0.0', '123',
    '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    'integration.ping:test:first', 'succeeded', now() - interval '1 second', now(), 1000,
    null, null, 'Respond to Webhook', '{"safe":true}'::jsonb
  )$$,
  'sanitize edilmiş workflow logu eklenir'
);

select * from finish();
rollback;
