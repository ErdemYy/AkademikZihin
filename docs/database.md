# Veritabanı

## FAZ 8 planlama tabloları ve RPC'leri

Planlama tabloları `study_preferences`, `study_plan_generation_requests`, `study_plans` ve `study_tasks`'tır. `request_study_plan_generation`, `claim_study_plan_generation`, `persist_study_plan_draft`, `approve_own_study_plan` ve `reject_own_study_plan` üretim/karar lifecycle'ını sınırlar. `study_task`, Calendar entity/outbox türlerine yeni migration içinde eklenmiştir.

## FAZ 7 bildirim tabloları ve RPC'leri

`notifications`, `notification_deliveries`, `push_devices` ve `notification_templates` public şemadadır; kişisel tablolarda RLS + FORCE RLS vardır. `private.push_device_secrets` yalnız şifreli token zarfını tutar. `claim_due_notifications`, `complete_notification_dispatch`, `upsert_push_device_secret`, `get_push_device_secret` ve `revoke_push_device` service-role-only RPC'lerdir.

## FAZ 6B Calendar tabloları, outbox ve inbound state

| Tablo | Şema / amaç | Browser erişimi |
| --- | --- | --- |
| `calendar_connections` | public bağlantı/takvim metadata'sı | authenticated yalnız kendi satırını okur |
| `calendar_connection_secrets` | private AES-GCM token ciphertext'i | yok |
| `calendar_oauth_states` | public API'de grant verilmeyen süreli state/hash metadata'sı | yok; yalnız dar RPC |
| `calendar_events` | entity-provider ID/ETag/sync durumu | authenticated yalnız kendi satırını okur |
| `calendar_sync_jobs` | transactional outbox, retry ve worker lock | authenticated yalnız kendi satırını okur |
| `calendar_sync_states` | calendar başına full/incremental durum, polling/push ve worker lock | authenticated yalnız kendi metadata'sını okur |
| `calendar_sync_state_secrets` | private AES-GCM `nextSyncToken` ciphertext'i | yok |
| `calendar_sync_conflicts` | güvenli alan snapshot/hash/ETag ve açık çözüm durumu | authenticated yalnız kendi satırını okur; update yok |
| `calendar_watch_channels` | channel ID, token hash, resource ID, expiry/message metadata | kullanıcı yalnız sınırlı durum/expiry kolonlarını okur |
| `calendar_busy_sources` | CalendarList ad/access role ve kullanıcı seçimi | authenticated yalnız kendi satırını okur; mutation RPC |
| `calendar_busy_blocks` | yalnız UTC başlangıç/bitiş, hash ve kısa cache expiry | authenticated yalnız kendi satırını okur |

Yeni public tablolar explicit GRANT + RLS + FORCE RLS kullanır. Dispatch/open sorgularında kısmi indeksler vardır. `claim_calendar_sync_state` stale-lock recovery ve `FOR UPDATE SKIP LOCKED` ile tek worker sağlar. 410 yalnız private tokenı silip state'i full-sync-required yapar; mapping/entity silmez. Conflict snapshot'larında açıklama/attendee yoktur; busy blok şemasında title/summary/description/location/attendee kolonu bulunmaz.

Akademik tablolardaki trigger yalnız aktif bağlantı varsa aynı transaction içinde outbox işi oluşturur. Polymorphic entity sahipliği trigger ile doğrulanır; tek canlı bağlantı ve tek aktif entity işi partial unique indekslerle korunur. Browser tabloları yazamaz, private token tablosuna hiçbir exposed rol erişemez. Worker işlemleri sabit `search_path`, dar execute grant, satır kilidi ve `SKIP LOCKED` kullanan `SECURITY DEFINER` RPC'lerdedir.

## FAZ 5 Telegram ve AI tabloları

| Tablo | Amaç | Browser erişimi |
| --- | --- | --- |
| `telegram_connections` | pending/active/revoked eşleştirme | authenticated yalnız kendi satırını okur |
| `telegram_link_tokens` | süreli tek kullanımlık link hash'i | authenticated yalnız kendi satırını okur |
| `telegram_updates` | update ID idempotency ve metadata | yok |
| `telegram_pending_actions` | taslak, callback hash'leri ve entity sonucu | yok |
| `ai_interactions` | raw içeriksiz model/schema/status metadata'sı | yok |

Aktif user/Telegram user/private chat eşleşmeleri partial unique indekslerle korunur. Beş tablo için RLS ve FORCE RLS etkindir; grant'lar explicit verilir. Authenticated RPC'ler link issue, web confirm/reject/revoke; service-role RPC'ler claim, update register/complete, context, pending create ve callback resolve işlemleridir. Tüm `SECURITY DEFINER` fonksiyonlar boş `search_path` ve dar execute grant taşır.

Assignment/exam yalnız `resolve_telegram_pending_action` içindeki satır kilitli transaction ile oluşturulur; assignment için `source_type=telegram`, `source_reference=telegram-update:{id}` kaydedilir.

## Genel görünüm

FAZ 2 veri modeli Supabase PostgreSQL 17 üzerinde migration tabanlıdır. Kişisel zamanlar `timestamptz` olarak UTC saklanır; uygulama `Europe/Istanbul` varsayılanıyla gösterir. Saat dilimsiz haftalık program/sessiz saat alanları `time`, dönem aralıkları `date` kullanır.

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : provisions
  AUTH_USERS ||--|| NOTIFICATION_PREFERENCES : provisions
  AUTH_USERS ||--o{ COURSES : owns
  COURSES ||--o{ COURSE_SCHEDULES : schedules
  COURSES ||--o{ ASSIGNMENTS : groups
  COURSES ||--o{ EXAMS : assesses
  AUTH_USERS ||--o{ COURSE_SCHEDULES : owns
  AUTH_USERS ||--o{ ASSIGNMENTS : owns
  AUTH_USERS ||--o{ EXAMS : owns
```

## Tablolar ve ilişkiler

| Tablo | Amaç | Sahiplik |
| --- | --- | --- |
| `profiles` | Kullanıcının e-posta, ad, locale ve zaman tercihleri | `id = auth.users.id` |
| `courses` | Ders tanımı, kredi/AKTS, zorluk ve devam sınırı | `user_id` |
| `course_schedules` | Haftalık ders saati ve tarih aralığı | `(course_id, user_id)` composite FK |
| `assignments` | Ödev/görev durumu, teslim ve ilerleme | Nullable `(course_id, user_id)` composite FK |
| `exams` | Sınav zamanı, ağırlık, hedef ve hazırlık | `(course_id, user_id)` composite FK |
| `notification_preferences` | Tekil kanal ve sessiz saat tercihleri | Unique `user_id` |

Kullanıcı silindiğinde tüm kişisel veriler `ON DELETE CASCADE` ile silinir. Ders silindiğinde program ve sınavlar cascade olur; ödevler korunur ve yalnızca nullable `course_id` alanı temizlenir.

## Constraint yaklaşımı

Genişletilebilir durum alanları PostgreSQL enum yerine `text + check constraint` kullanır. Ders zorluğu 1–5, hazırlık 0–5, gün 0–6, yüzde/not alanları 0–100 aralığındadır; negatif kredi, AKTS ve süre reddedilir. Metinler btrim/uzunluk sınırlarıyla korunur.

Ders rengi ya altı basamaklı HEX (`#12ABEF`) ya da 32 karaktere kadar küçük harfli tasarım token'ıdır. Aynı kullanıcıda aynı ders kodu yalnızca aktif dersler arasında, büyük/küçük harf duyarsız benzersizdir; pasif dönem kayıtları korunabilir.

Ödev `status = completed` olduğunda `completed_at` trigger ile oluşturulur. Görev tekrar açılırsa alan temizlenir. Teslim tarihi olmayan ödevler backlog öğesi olarak desteklenir.

## Kullanıcı sahipliği bütünlüğü

`courses` tablosu `(id, user_id)` için unique constraint taşır. Program, ödev ve sınav tabloları aynı iki alanı composite foreign key olarak referanslar. Böylece `assignments.user_id = A` iken `course_id` değeri Kullanıcı B'nin dersine ait olamaz. Bu kontrol service role veya RLS dışı SQL için de geçerlidir.

## İndeksler

- Dersler: `(user_id, is_active)`, `(user_id, name)`, `(user_id, code)`, aktif normalize kod unique partial index
- Program: `(user_id, day_of_week, start_time)`, `course_id`, `(user_id, start_date, end_date)`
- Ödev: `(user_id, status)`, `(user_id, due_at)`, `(user_id, course_id)`, açık işler için `(user_id, due_at)` partial index
- Sınav: `(user_id, exam_at)`, `(user_id, course_id)`, `(user_id, exam_type)`
- Foreign key ve unique constraint'lerin oluşturduğu indeksler ayrıca PostgreSQL tarafından yönetilir.

## Fonksiyonlar ve trigger'lar

`private.handle_updated_at` altı tabloda update zamanını yeniler. `private.handle_assignment_completion` tamamlanma zamanını yönetir. `private.handle_new_user`, Auth insert'inden profil ve bildirim tercihi oluşturur; `ON CONFLICT DO NOTHING` tekrar çalışmaya karşı idempotenttir. `private.handle_auth_user_email_updated`, Auth e-posta değişikliğini profile yansıtır.

Tüm fonksiyonlar boş `search_path` kullanır. Auth fonksiyonları zorunlu `SECURITY DEFINER`, diğerleri `SECURITY INVOKER` çalışır. Private şema Data API'ye açık değildir.

## Migration ve geri alma

Yeni migration her zaman `pnpm exec supabase migration new <ad>` ile oluşturulur. İleri yönlü düzeltme tercih edilir: üretim verisi olan bir migration silinmez veya yeniden yazılmaz; yeni telafi migration'ı eklenir. Yerelde `pnpm db:reset` sıfırdan yeniden uygulamayı doğrular. Uzak bağlantı/deployment FAZ 2 kapsamı dışındadır.

## Tip üretimi ve seed

`pnpm db:types`, yerel şemayı [`packages/shared-types/src/database.types.ts`](../packages/shared-types/src/database.types.ts) dosyasına üretir. Dosya otomatik üretilir ve manuel düzenlenmez; `db:types:check` drift'i yakalar.

`supabase/seed.sql` kasıtlı olarak demo/üretim verisi içermez. Test fixture'ları pgTAP transaction'ında oluşturulur ve rollback edilir.

## FAZ 4 otomasyon tabloları

`automation_requests`, her logical workflow/idempotency key çifti için tek kayıt tutar. `request_id`, ilk `nonce` ve `(workflow_name, idempotency_key)` unique; payload hash küçük harfli 64 karakter SHA-256'dır. Durumlar `received`, `processing`, `succeeded`, `failed`, `rejected` ile sınırlıdır.

`workflow_logs`, `queued/running/succeeded/failed/rejected/duplicate` tanılama olaylarını tutar. Raw body, JWT, Authorization header, e-posta ve stack trace varsayılan olarak saklanmaz. Metadata yalnız güvenli operation/category gibi alanlardan oluşur.

Replay geçmişi exposed olmayan `private.automation_request_nonces` tablosunda tutulur. Böylece aynı idempotency key'in yeni nonce ile güvenli duplicate olması mümkünken daha önceki nonce'ların tamamı reddedilir. `(observed_at)` indeksi gelecekteki retention cleanup'ını destekler.

Yeni public tablolar RLS + FORCE RLS kullanır ve policiesizdir; `anon` ile `authenticated` için bütün tablo yetkileri kaldırılmıştır. Yalnız server credential rolü gerekli select/insert/update grant'lerine ve RPC execute yetkilerine sahiptir. `register_automation_request` unique constraint'ler altında atomik created/duplicate/conflict/replay kararı verir. `process_integration_ping` request sonucu ve iki workflow logunu aynı transaction içinde tamamlar.

İndeksler request/nonce/idempotency unique anahtarlarına ek olarak kullanıcı, status, expiry, correlation, workflow ve execution sorgularını kapsar. Önerilen retention: başarılı workflow logları 30 gün, başarısızlar 90 gün, automation request ve nonce kayıtları 7–30 gün. FAZ 4 otomatik schedule cleanup oluşturmaz.
