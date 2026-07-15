-- FAZ 7: email and mobile push delivery infrastructure.
-- Raw push tokens are isolated in private and are stored only as encrypted envelopes.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  notification_type text not null,
  title text not null,
  body text not null,
  related_entity_type text,
  related_entity_id uuid,
  scheduled_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  status text not null default 'pending',
  priority text not null default 'normal',
  channels text[] not null default array['email','push']::text[],
  idempotency_key text not null,
  attempt_count integer not null default 0,
  max_attempts integer not null default 5,
  locked_at timestamptz,
  locked_by text,
  last_error_code text,
  sent_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notifications_id_user_unique unique (id, user_id),
  constraint notifications_idempotency_unique unique (user_id, idempotency_key),
  constraint notifications_type_allowed check (notification_type in (
    'daily_summary', 'evening_review', 'assignment_reminder', 'exam_reminder',
    'study_plan', 'critical_integration_error', 'test'
  )),
  constraint notifications_status_allowed check (status in (
    'pending', 'processing', 'sent', 'partially_sent', 'failed', 'cancelled'
  )),
  constraint notifications_priority_allowed check (priority in ('low', 'normal', 'high', 'critical')),
  constraint notifications_channels_allowed check (
    cardinality(channels) between 1 and 2 and channels <@ array['email','push']::text[]
  ),
  constraint notifications_entity_type_allowed check (
    related_entity_type is null or related_entity_type in ('assignment', 'exam', 'study_task', 'calendar_connection')
  ),
  constraint notifications_attempts_valid check (
    attempt_count between 0 and max_attempts and max_attempts between 1 and 20
  ),
  constraint notifications_lock_consistent check (
    (status = 'processing' and locked_at is not null and locked_by is not null)
    or status <> 'processing'
  ),
  constraint notifications_lengths check (
    char_length(title) between 1 and 300
    and char_length(body) between 1 and 10000
    and char_length(idempotency_key) between 1 and 200
    and (locked_by is null or char_length(locked_by) <= 100)
    and (last_error_code is null or char_length(last_error_code) <= 100)
  )
);

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null,
  device_label text,
  token_fingerprint text not null,
  app_version text,
  is_active boolean not null default true,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_devices_id_user_unique unique (id, user_id),
  constraint push_devices_platform_allowed check (platform in ('android', 'ios', 'web', 'mock')),
  constraint push_devices_fingerprint check (token_fingerprint ~ '^[a-f0-9]{12}$'),
  constraint push_devices_revoke_consistent check (
    (is_active and revoked_at is null) or (not is_active and revoked_at is not null)
  ),
  constraint push_devices_lengths check (
    device_label is null or char_length(device_label) <= 100
  )
);

create table private.push_device_secrets (
  push_device_id uuid primary key references public.push_devices (id) on delete cascade,
  token_hash text not null unique,
  token_encrypted jsonb not null,
  key_version integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_device_secrets_hash check (token_hash ~ '^[a-f0-9]{64}$'),
  constraint push_device_secrets_envelope check (jsonb_typeof(token_encrypted) = 'object'),
  constraint push_device_secrets_key_version check (key_version > 0)
);

create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  notification_id uuid not null,
  channel text not null,
  push_device_id uuid,
  destination_key text not null,
  status text not null default 'pending',
  attempt_count integer not null default 0,
  provider_message_id text,
  provider_error_code text,
  retry_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_deliveries_notification_owner_fk
    foreign key (notification_id, user_id) references public.notifications (id, user_id) on delete cascade,
  constraint notification_deliveries_device_owner_fk
    foreign key (push_device_id, user_id) references public.push_devices (id, user_id) on delete cascade,
  constraint notification_deliveries_unique unique (notification_id, channel, destination_key),
  constraint notification_deliveries_channel_allowed check (channel in ('email', 'push')),
  constraint notification_deliveries_status_allowed check (
    status in ('pending', 'processing', 'sent', 'failed', 'skipped')
  ),
  constraint notification_deliveries_device_channel check (
    (channel = 'push' and push_device_id is not null) or (channel = 'email' and push_device_id is null)
  ),
  constraint notification_deliveries_attempts check (attempt_count between 0 and 20),
  constraint notification_deliveries_lengths check (
    char_length(destination_key) between 1 and 200
    and (provider_message_id is null or char_length(provider_message_id) <= 512)
    and (provider_error_code is null or char_length(provider_error_code) <= 100)
  )
);

create table public.notification_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null,
  channel text not null,
  locale text not null default 'tr-TR',
  subject_template text,
  title_template text not null,
  body_text_template text not null,
  body_html_template text,
  version integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_templates_unique unique (template_key, channel, locale, version),
  constraint notification_templates_channel_allowed check (channel in ('email', 'push')),
  constraint notification_templates_version check (version > 0),
  constraint notification_templates_lengths check (
    char_length(template_key) between 1 and 100
    and char_length(locale) between 2 and 35
    and char_length(title_template) between 1 and 300
    and char_length(body_text_template) between 1 and 10000
    and (subject_template is null or char_length(subject_template) <= 300)
    and (body_html_template is null or char_length(body_html_template) <= 30000)
  )
);

create index notifications_due_idx on public.notifications (available_at, priority, created_at)
  where status in ('pending', 'failed');
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notification_deliveries_notification_idx on public.notification_deliveries (notification_id);
create index notification_deliveries_retry_idx on public.notification_deliveries (retry_at)
  where status = 'failed';
create index push_devices_user_active_idx on public.push_devices (user_id, last_seen_at desc)
  where is_active;

create trigger notifications_set_updated_at before update on public.notifications
for each row execute function private.handle_updated_at();
create trigger notification_deliveries_set_updated_at before update on public.notification_deliveries
for each row execute function private.handle_updated_at();
create trigger push_devices_set_updated_at before update on public.push_devices
for each row execute function private.handle_updated_at();
create trigger push_device_secrets_set_updated_at before update on private.push_device_secrets
for each row execute function private.handle_updated_at();
create trigger notification_templates_set_updated_at before update on public.notification_templates
for each row execute function private.handle_updated_at();

insert into public.notification_templates (
  template_key, channel, subject_template, title_template, body_text_template, body_html_template
) values
  ('daily_summary','email','Günlük Akademik Özet','Günlük Akademik Özet','Bugünkü dersleriniz, yaklaşan ödevleriniz, sınavlarınız ve çalışma görevleriniz hazır.','<h1>Günlük Akademik Özet</h1><p>Bugünkü akademik programınız hazır.</p>'),
  ('evening_review','email','Akşam Değerlendirmesi','Akşam Değerlendirmesi','Bugünün tamamlanan ve ertelenen çalışmalarını gözden geçirin.','<h1>Akşam Değerlendirmesi</h1><p>Bugünün kısa değerlendirmesi hazır.</p>'),
  ('assignment_reminder','email','Ödev Hatırlatması','Ödev Hatırlatması','Yaklaşan bir ödev tesliminiz var.','<h1>Ödev Hatırlatması</h1><p>Yaklaşan tesliminizi kontrol edin.</p>'),
  ('exam_reminder','email','Sınav Hatırlatması','Sınav Hatırlatması','Yaklaşan bir sınavınız var.','<h1>Sınav Hatırlatması</h1><p>Yaklaşan sınavınızı kontrol edin.</p>'),
  ('critical_integration_error','email','Bağlantı Uyarısı','Bağlantı Uyarısı','Bir entegrasyon bağlantısı kullanıcı müdahalesi gerektiriyor.','<h1>Bağlantı Uyarısı</h1><p>Entegrasyon ayarlarınızı kontrol edin.</p>'),
  ('daily_summary','push',null,'Günlük Akademik Özet','Bugünkü programınız hazır.',null),
  ('evening_review','push',null,'Akşam Değerlendirmesi','Günün kısa değerlendirmesi hazır.',null),
  ('assignment_reminder','push',null,'Ödev Hatırlatması','Yaklaşan bir tesliminiz var.',null),
  ('exam_reminder','push',null,'Sınav Hatırlatması','Yaklaşan bir sınavınız var.',null),
  ('critical_integration_error','push',null,'Bağlantı Uyarısı','Entegrasyon ayarlarınızı kontrol edin.',null);

create or replace function public.claim_due_notifications(
  p_worker_id text,
  p_batch_size integer default 20,
  p_lock_timeout_seconds integer default 300
) returns setof public.notifications
language plpgsql security definer set search_path = '' as $$
begin
  if p_worker_id is null or char_length(p_worker_id) not between 1 and 100 then
    raise exception 'INVALID_WORKER_ID';
  end if;
  if p_batch_size not between 1 and 100 then raise exception 'INVALID_BATCH_SIZE'; end if;
  return query
  with candidates as (
    select id from public.notifications
    where status in ('pending','failed') and available_at <= now() and scheduled_at <= now()
      and attempt_count < max_attempts
      and (locked_at is null or locked_at < now() - make_interval(secs => p_lock_timeout_seconds))
    order by case priority when 'critical' then 0 when 'high' then 1 when 'normal' then 2 else 3 end,
      available_at, created_at
    for update skip locked limit p_batch_size
  )
  update public.notifications n set status = 'processing', locked_at = now(), locked_by = p_worker_id,
    attempt_count = attempt_count + 1, last_error_code = null
  from candidates c where n.id = c.id returning n.*;
end;
$$;

create or replace function public.complete_notification_dispatch(
  p_notification_id uuid,
  p_worker_id text,
  p_status text,
  p_error_code text default null,
  p_retry_at timestamptz default null
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('sent','partially_sent','failed','cancelled','pending') then
    raise exception 'INVALID_NOTIFICATION_STATUS';
  end if;
  update public.notifications set status = p_status,
    last_error_code = left(p_error_code,100),
    available_at = coalesce(p_retry_at, available_at),
    sent_at = case when p_status in ('sent','partially_sent') then now() else sent_at end,
    cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
    locked_at = null, locked_by = null
  where id = p_notification_id and status = 'processing' and locked_by = p_worker_id;
  return found;
end;
$$;

create or replace function public.upsert_push_device_secret(
  p_user_id uuid,
  p_platform text,
  p_device_label text,
  p_app_version text,
  p_token_hash text,
  p_token_fingerprint text,
  p_token_encrypted jsonb,
  p_key_version integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_device_id uuid; v_existing_user_id uuid;
begin
  select s.push_device_id, d.user_id into v_device_id, v_existing_user_id
  from private.push_device_secrets s join public.push_devices d on d.id = s.push_device_id
  where s.token_hash = p_token_hash for update of s, d;
  if v_device_id is not null and v_existing_user_id <> p_user_id then
    delete from public.push_devices where id = v_device_id;
    v_device_id := null;
  end if;
  if v_device_id is not null then
    update public.push_devices set platform = p_platform,
      device_label = left(p_device_label,100), app_version = left(p_app_version,50),
      token_fingerprint = p_token_fingerprint, is_active = true, revoked_at = null, last_seen_at = now()
    where id = v_device_id;
    update private.push_device_secrets set token_encrypted = p_token_encrypted, key_version = p_key_version
    where push_device_id = v_device_id;
    return v_device_id;
  end if;
  insert into public.push_devices (user_id, platform, device_label, app_version, token_fingerprint)
  values (p_user_id,p_platform,left(p_device_label,100),left(p_app_version,50),p_token_fingerprint)
  returning id into v_device_id;
  insert into private.push_device_secrets (push_device_id,token_hash,token_encrypted,key_version)
  values (v_device_id,p_token_hash,p_token_encrypted,p_key_version);
  return v_device_id;
end;
$$;

create or replace function public.revoke_push_device(p_user_id uuid, p_device_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.push_devices set is_active = false, revoked_at = now()
  where id = p_device_id and user_id = p_user_id and is_active;
  return found;
end;
$$;

create or replace function public.get_push_device_secret(p_device_id uuid)
returns table (token_encrypted jsonb, token_hash text, key_version integer)
language sql security definer set search_path = '' as $$
  select s.token_encrypted, s.token_hash, s.key_version
  from private.push_device_secrets s
  join public.push_devices d on d.id = s.push_device_id
  where s.push_device_id = p_device_id and d.is_active;
$$;

alter table public.notifications enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.push_devices enable row level security;
alter table public.notification_templates enable row level security;
alter table public.notifications force row level security;
alter table public.notification_deliveries force row level security;
alter table public.push_devices force row level security;
alter table public.notification_templates force row level security;

create policy notifications_select_own on public.notifications for select to authenticated
using ((select auth.uid()) = user_id);
create policy notification_deliveries_select_own on public.notification_deliveries for select to authenticated
using ((select auth.uid()) = user_id);
create policy push_devices_select_own on public.push_devices for select to authenticated
using ((select auth.uid()) = user_id);

revoke all on table public.notifications, public.notification_deliveries, public.push_devices,
  public.notification_templates from public, anon, authenticated;
revoke all on table private.push_device_secrets from public, anon, authenticated;
grant select on table public.notifications, public.notification_deliveries, public.push_devices to authenticated;
grant all on table public.notifications, public.notification_deliveries, public.push_devices,
  public.notification_templates to service_role;
grant all on table private.push_device_secrets to service_role;

revoke all on function public.claim_due_notifications(text,integer,integer),
  public.complete_notification_dispatch(uuid,text,text,text,timestamptz),
  public.upsert_push_device_secret(uuid,text,text,text,text,text,jsonb,integer),
  public.revoke_push_device(uuid,uuid),
  public.get_push_device_secret(uuid) from public, anon, authenticated;
grant execute on function public.claim_due_notifications(text,integer,integer),
  public.complete_notification_dispatch(uuid,text,text,text,timestamptz),
  public.upsert_push_device_secret(uuid,text,text,text,text,text,jsonb,integer),
  public.revoke_push_device(uuid,uuid),
  public.get_push_device_secret(uuid) to service_role;
