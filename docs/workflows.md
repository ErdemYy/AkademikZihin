# n8n Workflow'ları

## FAZ 8 planlama workflow'u

WF-04 pending/failed generation request kimliklerini minimum Supabase sorgusuyla seçer ve `planning.generate` claim'li kısa ömürlü JWT ile server gateway'ini çağırır. Kullanıcı onayı workflow'un yetkisi değildir. WF-12 bağlantısı ve execution body saklamama kuralı diğer schedule akışlarıyla aynıdır.

## FAZ 7 bildirim workflow'ları

WF-02 günlük özet, WF-03 dispatcher ve WF-09 akşam değerlendirmesidir. Üçü de schedule trigger, workflow'a özel kısa ömürlü JWT, server-only gateway ve `errorWorkflow=akademikzihin-wf12` kullanır. Kaynak exportları execution payload saklamaz ve `pnpm n8n:test:notifications` ile drift/credential/endpoint bağı doğrulanır.

## FAZ 6B Calendar workflow'ları

| Kod | Amaç | Girdi / çıktı |
| --- | --- | --- |
| WF-10A | Google Calendar Outbound Dispatcher | Hazır outbox işi → JWT korumalı server gateway → sanitize sonuç logu |
| WF-10B | Google Calendar Inbound Synchronizer | push/manual/polling adayı → JWT gateway → full/incremental/410 recovery |
| WF-10C | Google Calendar Watch Channel Manager | aktif bağlantı → eksik/expiring kanal → yeni kanal → eski kanalı durdur |
| WF-10D | Google Calendar FreeBusy Refresh | uygunluk izinli bağlantı → seçili kaynaklar → privacy-safe busy cache |

WF-10A her dakika, WF-10B beş dakikada, WF-10C saatlik, WF-10D on beş dakikada çalışır. Atomik claim, sync token, Google çağrısı ve channel token gateway'dedir; n8n Google credential veya token taşımaz. Credential adı `AkademikZihin Calendar Gateway JWT`, source sürümleri 1.0.0 ve error workflow'ları WF-12'dir. Dört `n8n:test:calendar-*` komutu source/import/readiness, JWT claim'i, server-only gateway ve token taramasını doğrular.

## FAZ 5 Telegram workflow'ları

| Kod | Amaç | Girdi / çıktı |
| --- | --- | --- |
| WF-05 | Telegram Update Receiver | Secret header doğrulanmış update → idempotency → WF-06/07/08 |
| WF-06 | Structured Academic Task Parser | Mesaj + ders kataloğu → strict JSON taslak → pending action + ön izleme |
| WF-07 | Telegram Command Router | Türkçe komutlar ve `/start` link claim → güvenli HTML cevabı |
| WF-08 | Telegram Confirmation Handler | Callback token + chat/user → atomik confirm/reject |

Tümü `errorWorkflow=akademikzihin-wf12` taşır ve execution body saklamaz. Credential adları `AkademikZihin Telegram Webhook Secret`, `AkademikZihin Telegram Bot`, `AkademikZihin OpenAI Parser` ve `AkademikZihin Local Supabase` şeklindedir. Source sürümü 1.0.0, n8n sürümü 2.29.10'dur.

WF-05 yalnız private chat verisini route eder ve `update_id` ile tekrarları durdurur. WF-06 modelin araç/DB erişimine izin vermez; strict JSON Schema sonrası ders eşleşmesini deterministik doğrular. Belirsiz çıktı entity üretmez. WF-08 callback tokenını hashleyerek eşler ve entity insert + status değişikliğini aynı transaction'da yapar.

Yerel testte production workflow'a mock branch eklenmez. Telegram/OpenAI base URL'leri import anında mock sunucuya enjekte edilir. Test fixture workflow production manifestine girmez.

## Amaç

Otomasyon kataloğunu, dosya standardını ve güvenilirlik kurallarını tanımlar. Çalıştırılabilir workflow JSON'ları ilgili uygulama fazlarında `n8n/workflows/` altına eklenecektir.

## Katalog

| Kimlik | Ad | Planlanan faz |
| --- | --- | --- |
| WF-01 | Doğal dilden görev ekleme | FAZ 5 |
| WF-02 | Günlük özet | FAZ 7 |
| WF-03 | Bildirim dağıtıcısı | FAZ 7 |
| WF-04 | Akıllı çalışma planı | FAZ 8 |
| WF-05 | Belge işleme | FAZ 12 |
| WF-06 | Haftalık rapor | FAZ 15 |
| WF-07 | Devamsızlık risk uyarısı | FAZ 11 |
| WF-08 | Quiz ve aralıklı tekrar | FAZ 13 |
| WF-09 | Akşam değerlendirmesi | FAZ 7 |
| WF-10 | Google Calendar senkronizasyonu | FAZ 6 |
| WF-11 | E-posta duyuru analizi | FAZ 16 |
| WF-12 | Hata işleme | FAZ 4 |

## Dosya ve belge standardı

- Dosyalar `WF-XX-kebab-case-name.json` biçiminde adlandırılır.
- Her workflow için amaç, tetikleyici, girdi, çıktı, hata durumları, environment değişkenleri ve çalıştırma yöntemi belgelenir.
- Workflow JSON'u credential, API anahtarı, gerçek webhook adresi veya kişisel veri içermez.
- Credential eşlemeleri örnek adlarla belgelenir ve gerçek değerler n8n credential store'da tutulur.

## Güvenlik ve güvenilirlik

- Webhook istekleri HMAC veya eşdeğer yöntemle doğrulanır.
- Request ID ve idempotency key taşınır; tekrar gelen istek çift kayıt üretmez.
- Dış girdiler ve AI çıktıları şemayla doğrulanır.
- Retry sayısı ve backoff sınırlıdır; kalıcı hatalar kullanıcıya veya geliştiriciye bildirilir.
- Loglarda hassas alanlar maskelenir.
- Kritik takvim ve içerik işlemleri kullanıcı onayı ister.

## Mevcut durum

FAZ 6A sonunda production manifesti WF-00, WF-05–WF-08, WF-10A ve WF-12'yi içerir. Import/export, publish, readiness, drift ve mock test prosedürleri uygulanmıştır; WF-10A yalnız outbound Calendar akışıdır.
# FAZ 4 workflow standardı

## Katalog ve sürümleme

Git içindeki `n8n/workflows/manifest.json` katalog kaynağıdır. Workflow kodu, deterministic ID, dosya, semantik sürüm, n8n sürümü, geliştirme aktivasyonu ve mantıksal credential isimlerini içerir. Workflow ID değişmez; aynı JSON yeniden import edildiğinde update olur, duplicate oluşmaz. Source JSON her zaman `active: false` tutulur; publish ayrı ve görünür adımdır.

| Kod | ID | Sürüm | Amaç |
| --- | --- | --- | --- |
| WF-00 | `akademikzihin-wf00` | 1.0.0 | JWT korumalı `integration.ping` production webhook |
| WF-12 | `akademikzihin-wf12` | 1.0.0 | Merkezi sanitize otomatik hata işleyici |

Test fixture `n8n/tests/fixtures/WF-TEST-forced-error.json` üretim manifestine dahil değildir; test sonunda unpublish edilir.

## Request ve response

Request schema version `1`; operation allowlist yalnız `integration.ping`'dir. Zorunlu alanlar request/correlation UUID, güvenli idempotency key, deneme başına nonce UUID, UTC `issuedAt`, server-derived `user.id`, web locale/timezone context ve operation payload'dır. Ping payload mesajı `AkademikZihin integration check` değeridir.

Başarılı response `ok`, schema/operation, request/correlation, nullable execution ID, duplicate flag ve `{pong, receivedAt}` taşır. Hata response'u aynı takip alanlarıyla code/message/retryable taşır. Teknik n8n/SQL/stack mesajı kullanıcıya dönmez.

## JWT, replay ve idempotency

Credential `AkademikZihin Webhook JWT`; passphrase ve yalnız HS256. Claim'ler `iss=akademikzihin-web`, `aud=akademikzihin-n8n`, authenticated UUID `sub`, request UUID `jti`, `iat/nbf/exp`, `workflow=integration.ping`, `schema_version=1` değerleridir. Varsayılan TTL 60, maksimum 120 saniyedir.

WF-00 n8n'in imza kontrolünden sonra verified `jwtPayload` ile body/header alanlarını eşleştirir. `issuedAt` geçmiş 120/gelecek 30 saniye sınırındadır. Canonical payload SHA-256 atomik RPC'ye gider. Aynı key+hash duplicate response, aynı key+farklı hash 409 conflict, kullanılmış nonce 409 replay üretir.

## Credential ve aktivasyon

Gerekli mantıksal adlar `AkademikZihin Webhook JWT` (`jwtAuth`) ve `AkademikZihin Local Supabase` (`supabaseApi`). Source export yalnız ID/ad referansı taşır. Import scripti secret'ları `.runtime` altında 0600 geçici JSON'a yazar, CLI import eder ve `finally` ile siler.

`pnpm n8n:activate`, gerçek 2.29.10 runtime davranışı nedeniyle önce WF-12'yi, sonra WF-00'ı `publish:workflow` ile publish eder ve restart sonrası production webhook readiness bekler. Test URL yalnız editor geliştirmesinde kullanılabilir; otomatik testler `/webhook/akademikzihin/v1/...` production yolunu kullanır.

## Error Workflow

WF-00 ve WF-TEST settings içinde `errorWorkflow=akademikzihin-wf12` taşır. WF-12 Error Trigger ile başlar, nested hassas alanları maskeler, hatayı sınıflandırır ve Supabase RPC ile `failed` log yazar. WF-12 kendisine veya başka error workflow'a bağlı değildir; loglama hatasında recursion oluşmaz. E-posta/Telegram bildirimi FAZ 4'te yoktur.

## Import, export ve drift

```text
pnpm n8n:validate
pnpm n8n:import
pnpm n8n:activate
pnpm n8n:readiness
pnpm n8n:export
pnpm n8n:check-drift
pnpm n8n:deactivate
```

Normalizer instance timestamp/shared/meta/active alanlarını temizler, node'ları ID ile sıralar ve runtime Supabase URL'sini placeholder'a çevirir. Pinned data, inline token/key/private key, gerçek e-posta, auth=None, wildcard CORS, credentialless Supabase ve yasak file/command node'ları validation hatasıdır.
