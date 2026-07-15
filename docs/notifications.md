# E-posta ve Mobil Bildirimler (FAZ 7)

## Mimari

`notifications` atomik olarak `claim_due_notifications` RPC'siyle sahiplenilir. Next.js server dispatcher kullanıcı tercihini, timezone'a göre sessiz saatleri ve kanal hedeflerini kontrol eder. Her e-posta veya cihaz gönderimi `notification_deliveries` içinde benzersiz `(notification_id, channel, destination_key)` anahtarıyla izlenir; başarılı kanal retry sırasında yeniden gönderilmez.

FCM tokenının SHA-256 hash'i ve 12 karakterlik fingerprint'i dışında açık değer saklanmaz. AES-256-GCM zarfı yalnız `private.push_device_secrets` tablosundadır. Kayıt, okuma ve revoke RPC'leri yalnız `service_role` için çalışır; mobil istemci authenticated `/api/push-devices` sınırını kullanır. Firebase service-account private key'i, e-posta API anahtarı ve n8n JWT secretı server-only ortam değişkenleridir.

## Sağlayıcılar ve mock doğrulama

`EmailProvider.sendEmail()` generic mock veya Resend HTTP API'sini; `PushProvider.sendPush()` FCM HTTP v1'i soyutlar. Test sunucusu başarı, invalid token, HTTP 429, timeout ve 5xx cevaplarını üretir. Invalid token cihazı pasifleştirir; retryable cevaplar 30 saniyeden başlayan üstsel backoff uygular. HTML içerik escape edilir, responsive Türkçe şablon ve düz metin alternatifi birlikte gönderilir.

Canlı test için `.env` oluşturmayın. [`.env.example`](../.env.example) alanlarını deployment secret store veya geçici process environment ile sağlayın. `EMAIL_PROVIDER=resend` için `EMAIL_API_BASE_URL=https://api.resend.com/`; FCM HTTP v1 için `FCM_PROVIDER=http_v1`, `FCM_API_BASE_URL=https://fcm.googleapis.com/v1/`, proje kimliği, service-account e-postası ve private key gerekir. Credentiallar source'a veya browser bundle'a eklenmez.

## Workflow'lar

- WF-02, profil timezone'u ve `daily_summary_time` eşleştiğinde günlük özeti güvenli gateway'de oluşturur.
- WF-03, zamanı gelen kayıtları claim edip kanal bazında dağıtır.
- WF-09, profil `evening_summary_time` eşleştiğinde deterministik akşam değerlendirmesi oluşturur.

Üç akış da kısa ömürlü `AkademikZihin Notification Gateway JWT` kullanır, execution body saklamaz ve WF-12'ye bağlıdır. Kaynak kontrolü: `pnpm n8n:test:notifications`. Runtime doğrulaması: `pnpm n8n:import`, `pnpm n8n:activate`, `pnpm n8n:readiness`, `pnpm n8n:check-drift`.

## Kullanıcı ayarları

`/settings` e-posta, push, günlük/akşam özeti, ödev/sınav hatırlatmaları ve sessiz saatleri yönetir. Test e-postası ve test push yalnız authenticated server action üzerinden kuyruğa alınır. Browser bir bildirimi doğrudan `sent` yapamaz.
