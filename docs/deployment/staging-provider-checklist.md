# Staging provider gerçek smoke kontrol listesi

Gerçek test yalnız ayrı staging hesabı, kurmaca kullanıcı ve kullanıcı tarafından sağlanmış credential ile yapılır. Production botu, takvimi, posta kutusu, Firebase projesi veya AI anahtarı kullanılmaz.

## Telegram

BotFather’da ayrı bot oluşturun; tokenı yalnız secret store’a yazın. Webhook URL:

```text
https://hooks-staging.<domain>/webhook/telegram
```

Kontrol sırası: `getMe`, staging komutlarını yükleme, `setWebhook` sırasında `secret_token`, `getWebhookInfo`, yanlış secret ile 401/403, doğru secret ile private chat, link tokenı, doğal dil ödev, kullanıcı onayı, assignment kaydı ve test verisi temizliği. Grup mesajı kabul edilmemelidir.

## Google Calendar

Google Cloud Console:

- API & Services > Library > Google Calendar API: Enabled
- OAuth consent screen: Testing
- Test users: yalnız staging test hesabı
- OAuth client type: Web application
- Authorized redirect URI: `https://staging.<domain>/api/integrations/google-calendar/callback`
- Scope: `calendar.app.created`; yalnız FreeBusy gerektiğinde `calendar.freebusy` ve `calendar.calendarlist.readonly`
- Push URL: `https://staging.<domain>/api/webhooks/google-calendar`

Kontrol sırası: OAuth state/PKCE, refresh token encryption, dedicated `AkademikZihin Staging` calendar, outbound ve inbound sync, ETag çatışması, FreeBusy, watch renewal/revoke ve test event temizliği.

## E-posta gönderimi

Resend veya SMTP için ayrı staging credential ve yalnız test recipient kullanın. Kontrol sırası: test e-postası, günlük özet, ödev hatırlatması, hatalı recipient, 429 ve 5xx mock/fault davranışı, retry/idempotency ve delivery logunda secret bulunmaması.

## Akademik e-posta okuma

Gmail OAuth Console’da redirect:

```text
https://staging.<domain>/api/integrations/email/callback
```

Scope yalnız `gmail.readonly`. Kontrol sırası: kurmaca duyuru, prompt injection metni, assignment extraction, kullanıcı onayı, duplicate `messageId`, revoke ve token ciphertext doğrulaması. Kişisel posta kutusu kullanılmaz.

## Firebase Cloud Messaging

Ayrı Firebase projesi ve staging Android app kaydı gerekir. Service account JSON Git’e konmaz; alanları secret store’da tutulur. Token register/refresh/revoke, assignment/exam/study-task, foreground/background delivery, deep link ve invalid token cleanup test edilir.

## AI ve embedding

Staging key için günlük/aylık düşük bütçe ve provider rate limit ayarlanır. Model adları env’den gelir. Assignment/exam structured parse, belge özeti, quiz, flashcard, embedding/RAG, şema dışı çıktı, 429, timeout ve maliyet metriği test edilir. Prompt veya belge içeriği sağlayıcı loguna gereksiz biçimde yazılmaz.

## Mevcut doğrulama

Credential bulunmadığı için gerçek provider çağrıları çalıştırılmamıştır. CI ve yerel testlerde Telegram, Google, e-posta, Firebase ve AI mock/fault senaryoları korunmuştur.
