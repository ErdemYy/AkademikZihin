# Staging secret yönetimi

Bu belge secret değerlerini değil, yalnız isimlerini ve işletim kurallarını içerir. Gerçek değerler Git’e, issue’ya, CI artifact’ına, ekran görüntüsüne veya uygulama loguna yazılmaz.

## Saklama modeli

- Sunucu: `infrastructure/staging/env.staging`, sahip `root` veya ayrılmış deployment kullanıcısı, dosya modu `0600`.
- GitHub: yalnız `staging` Environment secretları. Repository-level veya production Environment secretı kullanılmaz.
- Yerel prova: process sırasında üretilen geçici değerler; dosya ve volume prova sonunda silinir.
- Development, staging ve production için ayrı anahtarlar kullanılır. JWT, n8n encryption, token encryption ve backup anahtarı ortamlar arasında tekrar kullanılmaz.

## Secret grupları

### Supabase

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable/anon; tarayıcıda bulunabilir)
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (yalnız sunucu)
- `SUPABASE_PROJECT_REF`
- `SUPABASE_ACCESS_TOKEN` (yalnız migration yönetimi)
- `SUPABASE_DB_PASSWORD`
- `DATABASE_URL` (tercihen pooler/transaction bağlantısı)

### n8n

- `N8N_ENCRYPTION_KEY`
- `N8N_WEBHOOK_JWT_SECRET`
- `N8N_CALENDAR_GATEWAY_JWT_SECRET`
- `N8N_NOTIFICATION_GATEWAY_JWT_SECRET`
- `N8N_EMAIL_GATEWAY_JWT_SECRET`

### Internal JWT

- `CRON_SECRET`
- Yukarıdaki dört gateway/webhook JWT secretı
- Issuer, audience ve kısa TTL değerleri secret değildir ama ortamlar arasında doğru eşleşmelidir.

### Token encryption

- `APP_ENCRYPTION_KEY`
- `GOOGLE_TOKEN_ENCRYPTION_KEY`
- `EMAIL_TOKEN_ENCRYPTION_KEY`
- `NOTIFICATION_TOKEN_ENCRYPTION_KEY`
- `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`

### Telegram

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_BOT_USERNAME`
- `TELEGRAM_WEBHOOK_SECRET`
- `TELEGRAM_PUBLIC_WEBHOOK_URL`

### Google OAuth

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_OAUTH_REDIRECT_URI`
- `GOOGLE_CALENDAR_WEBHOOK_URL`

### Email provider

- `EMAIL_PROVIDER`
- `EMAIL_FROM`
- `EMAIL_PROVIDER_API_KEY` veya `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`
- Akademik e-posta için `EMAIL_GOOGLE_CLIENT_ID`, `EMAIL_GOOGLE_CLIENT_SECRET`, `EMAIL_GOOGLE_OAUTH_REDIRECT_URI`

### Firebase

- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`

Service account JSON dosyası Git’e eklenmez. Multiline private key secret store üzerinden verilir ve loglanmaz.

### AI / Embedding

- `OPENAI_API_KEY`
- `OPENAI_API_BASE_URL`
- `OPENAI_MODEL_TASK_PARSER`
- `OPENAI_MODEL_SUMMARY`
- `OPENAI_MODEL_QUIZ`
- `OPENAI_MODEL_EMBEDDING`

Staging hesabında harcama limiti ve rate limit uygulanır.

### Backup encryption

- `BACKUP_PASSPHRASE_FILE`: secretın kendisi değil, `0600` modlu dosya yolu.
- `BACKUP_S3_ENDPOINT`
- `BACKUP_S3_BUCKET`
- `BACKUP_S3_REGION`
- `BACKUP_S3_ACCESS_KEY_ID`
- `BACKUP_S3_SECRET_ACCESS_KEY`

### Monitoring alerts

- `GRAFANA_ADMIN_PASSWORD`
- `ALERT_WEBHOOK_URL`

## GitHub Actions isimleri

Staging Environment için gerektiğinde şu isimler kullanılır:

```text
STAGING_SUPABASE_PROJECT_REF
STAGING_SUPABASE_ACCESS_TOKEN
STAGING_SUPABASE_DB_PASSWORD
STAGING_DEPLOY_HOST
STAGING_DEPLOY_USER
STAGING_DEPLOY_SSH_KEY
STAGING_DEPLOY_HOST_KEY
STAGING_TELEGRAM_BOT_TOKEN
STAGING_TELEGRAM_WEBHOOK_SECRET
STAGING_GOOGLE_CLIENT_ID
STAGING_GOOGLE_CLIENT_SECRET
STAGING_EMAIL_PROVIDER_API_KEY
STAGING_FIREBASE_PRIVATE_KEY
STAGING_OPENAI_API_KEY
STAGING_ALERT_WEBHOOK_URL
```

Bu görevde kullanıcı tarafından sağlanmış değer olmadığı için hiçbiri yazılmamıştır.

## Rotation prosedürü

1. Etkilenen secret için yeni staging değeri provider tarafında üretin.
2. Eski değeri silmeden secret store’a yeni değeri yazın.
3. Bağımlı servisleri kontrollü yeniden başlatın ve health/smoke testini çalıştırın.
4. Eski değeri revoke edin.
5. Auth/session etkisi varsa test kullanıcısının oturumunu yenileyin.
6. Loglarda secretın bulunmadığını `pnpm security:scan` ve sanitize log kontrolüyle doğrulayın.
7. Tarih, sorumlu ve doğrulama kanıtını secret değeri olmadan operasyon kaydına ekleyin.

Sızıntı şüphesinde önce revoke/rotate yapılır; geçmişten secret silmek tek başına yeterli kabul edilmez.
