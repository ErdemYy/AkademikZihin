# Staging için tek seferlik manuel bilgi ve erişim listesi

Bu dosya erişim eksiklerinin tek merkezidir. Aşağıdaki değerler Codex’e sohbet içinde secret olarak gönderilmek yerine mümkünse ilgili sağlayıcının secret store’una doğrudan eklenmelidir.

## GitHub

- GitHub CLI kurulumu ve `gh auth login` ile yetkilendirme
- Private repository oluşturma yetkisi olan GitHub hesabı/organizasyonu
- Repository URL’si (daha önce başka yerde oluşturulduysa)

Yetki geldikten sonra: private repo, `main`/`staging`, branch protection, staging Environment, Actions run ve `v1.0.0-rc.1` pre-release tamamlanır.

## VPS ve DNS

- VPS IP
- SSH kullanıcı adı
- Deployment için SSH public key
- Domain
- DNS sağlayıcısı
- Onaylanan staging subdomainleri:
  - `staging.<domain>`
  - `hooks-staging.<domain>`
  - `automation-staging.<domain>`
- n8n editor allow-list için VPN/Tailscale veya yönetim CIDR’ları
- ACME bildirim e-postası

DNS kayıtları:

```text
A staging.<domain> -> VPS_IP
A hooks-staging.<domain> -> VPS_IP
A automation-staging.<domain> -> VPS_IP
```

Cloudflare proxy kullanılıyorsa OAuth redirect, Telegram webhook secret headerı, request body limiti ve gerçek client IP aktarımı ayrıca doğrulanmalıdır.

## Supabase staging

- Proje: `tnwjjqjncgdljffklfmu` (`AkademikZihin`, `eu-central-1`)
- CLI için `SUPABASE_ACCESS_TOKEN`
- CLI link/migration doğrulaması için `SUPABASE_DB_PASSWORD`
- Auth Site URL: `https://staging.<domain>`
- Auth redirect allow-list: `https://staging.<domain>/auth/callback`

Migrationlar bağlı Supabase uygulaması üzerinden uygulanmıştır. CLI link, dashboard backup/PITR planı ve Auth URL değişikliği credential/dashboard erişimiyle tamamlanmalıdır.

## Provider staging değerleri

- Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`
- Google: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, test kullanıcı hesabı
- Email: Resend staging API key veya SMTP credential, doğrulanmış test sender/recipient
- Akademik e-posta: ayrı Gmail test hesabı OAuth erişimi veya IMAP test hesabı
- Firebase: ayrı staging project ID/client email/private key ve Android `google-services.json` güvenli dağıtım yöntemi
- AI/embedding: staging API key, model adları, günlük harcama limiti
- Monitoring: test alert webhook hedefi
- Off-site backup: S3-compatible endpoint/bucket/region/access key/secret key

## Android

- Android SDK/platform-tools (`adb`) PATH kurulumu
- USB debugging açık temiz test cihazı veya emülatör
- Mevcut güvenli release keystore yolu, alias ve parolalar (secret store üzerinden)
- Play Console internal testing erişimi

## Hukuki/yayın placeholderları

- Veri sorumlusu gerçek unvanı
- Tebligat/iletişim adresi
- Gizlilik ve hesap silme için gerçek iletişim e-postası
- Gizlilik politikası ve hesap silme için yayınlanacak HTTPS URL’leri
- Hukuk uzmanı inceleme/onay sonucu
