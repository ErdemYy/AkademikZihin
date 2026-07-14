begin;

create extension if not exists pgtap with schema extensions;

select plan(56);

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-0000000000a1',
    'authenticated',
    'authenticated',
    'user-a@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Kullanıcı A"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-0000000000b1',
    'authenticated',
    'authenticated',
    'user-b@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

select is((select count(*) from public.profiles), 2::bigint, 'Auth iki profil oluşturur');
select is(
  (select timezone from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'Europe/Istanbul',
  'Profil varsayılan zaman dilimi doğrudur'
);
select is(
  (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'Kullanıcı A',
  'Güvenli full_name metadata alanı kopyalanır'
);
select is(
  (select count(*) from public.notification_preferences),
  2::bigint,
  'Auth iki bildirim tercihi oluşturur'
);
select is(
  (select quiet_hours_start from public.notification_preferences where user_id = '00000000-0000-0000-0000-0000000000a1'),
  '23:00'::time,
  'Sessiz saat başlangıcı doğrudur'
);
select is(
  (select quiet_hours_end from public.notification_preferences where user_id = '00000000-0000-0000-0000-0000000000a1'),
  '08:00'::time,
  'Sessiz saat bitişi doğrudur'
);

select lives_ok(
  $$update auth.users set email = 'user-a-updated@example.test' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'Auth e-posta güncellemesi güvenle çalışır'
);
select is(
  (select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'user-a-updated@example.test',
  'Profil e-postası Auth ile senkronize olur'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is((select count(*) from public.profiles), 1::bigint, 'Kullanıcı A kendi profilini görür');
select is(
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'),
  0::bigint,
  'Kullanıcı A, Kullanıcı B profilini göremez'
);
select throws_ok(
  $$insert into public.profiles (id) values ('00000000-0000-0000-0000-0000000000b1')$$,
  '42501'
);
select lives_ok(
  $$update public.profiles set locale = 'tr-TR' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'Kullanıcı kendi profilini günceller'
);
select is(
  (select count(*) from public.notification_preferences),
  1::bigint,
  'Kullanıcı yalnızca kendi bildirim tercihini görür'
);
select throws_ok(
  $$insert into public.notification_preferences (user_id) values ('00000000-0000-0000-0000-0000000000a1')$$,
  '42501'
);

select lives_ok(
  $$
    insert into public.courses (id, user_id, name, code, credit, difficulty_level)
    values (
      '10000000-0000-0000-0000-0000000000a1',
      '00000000-0000-0000-0000-0000000000a1',
      'Algoritmalar',
      'CS101',
      4,
      3
    )
  $$,
  'Kullanıcı A kendi dersini ekler'
);
select is((select count(*) from public.courses), 1::bigint, 'Kullanıcı A kendi dersini görür');
select throws_ok(
  $$
    update public.courses
    set user_id = '00000000-0000-0000-0000-0000000000b1'
    where id = '10000000-0000-0000-0000-0000000000a1'
  $$,
  '42501'
);
select throws_ok(
  $$insert into public.courses (user_id, name, difficulty_level) values ('00000000-0000-0000-0000-0000000000a1', 'Geçersiz', 6)$$,
  '23514'
);
select throws_ok(
  $$insert into public.courses (user_id, name, credit) values ('00000000-0000-0000-0000-0000000000a1', 'Geçersiz', -1)$$,
  '23514'
);
select throws_ok(
  $$insert into public.courses (user_id, name, code) values ('00000000-0000-0000-0000-0000000000a1', 'Tekrar', 'cs101')$$,
  '23505'
);

select lives_ok(
  $$
    insert into public.course_schedules (
      id, user_id, course_id, day_of_week, start_time, end_time, start_date
    ) values (
      '20000000-0000-0000-0000-0000000000a1',
      '00000000-0000-0000-0000-0000000000a1',
      '10000000-0000-0000-0000-0000000000a1',
      1,
      '09:00',
      '10:30',
      '2026-09-01'
    )
  $$,
  'Geçerli program kaydı eklenir'
);
select throws_ok(
  $$
    insert into public.course_schedules (user_id, course_id, day_of_week, start_time, end_time, start_date)
    values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 7, '09:00', '10:00', '2026-09-01')
  $$,
  '23514'
);
select throws_ok(
  $$
    insert into public.course_schedules (user_id, course_id, day_of_week, start_time, end_time, start_date)
    values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 1, '10:00', '09:00', '2026-09-01')
  $$,
  '23514'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$
    insert into public.courses (id, user_id, name, code)
    values (
      '10000000-0000-0000-0000-0000000000b1',
      '00000000-0000-0000-0000-0000000000b1',
      'Veri Yapıları',
      'CS102'
    )
  $$,
  'Kullanıcı B kendi dersini ekler'
);
select is((select count(*) from public.courses), 1::bigint, 'Kullanıcı B, Kullanıcı A dersini göremez');
select is(
  (select count(*) from public.course_schedules),
  0::bigint,
  'Kullanıcı B, Kullanıcı A programını göremez'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$
    insert into public.course_schedules (user_id, course_id, day_of_week, start_time, end_time, start_date)
    values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000b1', 2, '09:00', '10:00', '2026-09-01')
  $$,
  '23503'
);

select lives_ok(
  $$
    insert into public.assignments (id, user_id, course_id, title, progress_percent)
    values (
      '30000000-0000-0000-0000-0000000000a1',
      '00000000-0000-0000-0000-0000000000a1',
      '10000000-0000-0000-0000-0000000000a1',
      'Analiz ödevi',
      10
    )
  $$,
  'Geçerli ödev eklenir'
);
select lives_ok(
  $$update public.assignments set status = 'completed' where id = '30000000-0000-0000-0000-0000000000a1'$$,
  'Ödev tamamlanır'
);
select ok(
  (select completed_at is not null from public.assignments where id = '30000000-0000-0000-0000-0000000000a1'),
  'Tamamlanan ödevin completed_at alanı oluşur'
);
select lives_ok(
  $$update public.assignments set status = 'in_progress' where id = '30000000-0000-0000-0000-0000000000a1'$$,
  'Ödev tekrar açılır'
);
select ok(
  (select completed_at is null from public.assignments where id = '30000000-0000-0000-0000-0000000000a1'),
  'Tekrar açılan ödevin completed_at alanı temizlenir'
);
select throws_ok(
  $$insert into public.assignments (user_id, title, status) values ('00000000-0000-0000-0000-0000000000a1', 'Geçersiz', 'unknown')$$,
  '23514'
);
select throws_ok(
  $$insert into public.assignments (user_id, title, progress_percent) values ('00000000-0000-0000-0000-0000000000a1', 'Geçersiz', 101)$$,
  '23514'
);
select throws_ok(
  $$
    insert into public.assignments (user_id, course_id, title)
    values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000b1', 'Geçersiz bağ')
  $$,
  '23503'
);
select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and indexname = 'assignments_user_open_due_at_idx'
  ),
  'Açık görev partial indeksi vardır'
);

select lives_ok(
  $$
    insert into public.exams (
      id, user_id, course_id, exam_type, title, exam_at, weight_percent
    ) values (
      '40000000-0000-0000-0000-0000000000a1',
      '00000000-0000-0000-0000-0000000000a1',
      '10000000-0000-0000-0000-0000000000a1',
      'midterm',
      'Ara sınav',
      '2026-11-01T10:00:00Z',
      40
    )
  $$,
  'Geçerli sınav eklenir'
);
select throws_ok(
  $$
    insert into public.exams (user_id, course_id, exam_type, title, exam_at, weight_percent)
    values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 'final', 'Geçersiz', now(), 101)
  $$,
  '23514'
);
select throws_ok(
  $$
    insert into public.exams (user_id, course_id, exam_type, title, exam_at)
    values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 'unknown', 'Geçersiz', now())
  $$,
  '23514'
);
select throws_ok(
  $$
    insert into public.exams (user_id, course_id, exam_type, title, exam_at)
    values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000b1', 'quiz', 'Geçersiz bağ', now())
  $$,
  '23503'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select is((select count(*) from public.assignments), 0::bigint, 'Kullanıcı B, Kullanıcı A ödevini göremez');
select is((select count(*) from public.exams), 0::bigint, 'Kullanıcı B, Kullanıcı A sınavını göremez');

reset role;
update public.courses
set updated_at = '2000-01-01T00:00:00Z'
where id = '10000000-0000-0000-0000-0000000000a1';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$update public.courses set name = 'Algoritmalar II' where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'Ders güncellemesi çalışır'
);
select ok(
  (select updated_at > '2000-01-01T00:00:00Z' from public.courses where id = '10000000-0000-0000-0000-0000000000a1'),
  'updated_at trigger tarafından yenilenir'
);

reset role;
set local role anon;
select throws_ok($$select * from public.profiles$$, '42501');
select throws_ok(
  $$insert into public.courses (user_id, name) values ('00000000-0000-0000-0000-0000000000a1', 'Anon ders')$$,
  '42501'
);

reset role;
select is(
  (
    select count(*)
    from pg_class
    join pg_namespace on pg_namespace.oid = pg_class.relnamespace
    where pg_namespace.nspname = 'public'
      and pg_class.relname in (
        'profiles',
        'courses',
        'course_schedules',
        'assignments',
        'exams',
        'notification_preferences'
      )
      and pg_class.relrowsecurity
  ),
  6::bigint,
  'Bütün kişisel tablolarda RLS açıktır'
);
select ok(
  not exists (
    select 1
    from information_schema.role_table_grants
    where grantee = 'anon'
      and table_schema = 'public'
      and table_name in (
        'profiles',
        'courses',
        'course_schedules',
        'assignments',
        'exams',
        'notification_preferences'
      )
  ),
  'Anon rolünde kişisel tablo yetkisi yoktur'
);

create trigger on_auth_user_created_idempotency_test
after insert on auth.users
for each row execute function private.handle_new_user();

select lives_ok(
  $$
    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000',
      '00000000-0000-0000-0000-0000000000c1',
      'authenticated',
      'authenticated',
      'user-c@example.test',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{}'::jsonb,
      now(),
      now(),
      '',
      '',
      '',
      ''
    )
  $$,
  'Auth provisioning trigger tekrar çalışsa da insert başarılıdır'
);
select is(
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000c1'),
  1::bigint,
  'Tekrarlanan trigger çift profil oluşturmaz'
);
select is(
  (
    select count(*)
    from public.notification_preferences
    where user_id = '00000000-0000-0000-0000-0000000000c1'
  ),
  1::bigint,
  'Tekrarlanan trigger çift bildirim tercihi oluşturmaz'
);

drop trigger on_auth_user_created_idempotency_test on auth.users;

select throws_ok(
  $$insert into public.notification_preferences (user_id) values ('00000000-0000-0000-0000-0000000000a1')$$,
  '23505'
);
select lives_ok(
  $$delete from auth.users where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'Auth kullanıcısı silinebilir'
);
select is(
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'),
  0::bigint,
  'Auth silme profili cascade siler'
);
select is(
  (
    select count(*)
    from public.notification_preferences
    where user_id = '00000000-0000-0000-0000-0000000000b1'
  ),
  0::bigint,
  'Auth silme bildirim tercihini cascade siler'
);
select is(
  (select count(*) from public.courses where user_id = '00000000-0000-0000-0000-0000000000b1'),
  0::bigint,
  'Auth silme ilişkili dersleri cascade siler'
);

select * from finish();

rollback;
