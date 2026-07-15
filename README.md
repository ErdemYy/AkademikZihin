# AkademikZihin

FAZ 9 ile Android/iOS Flutter istemcisi; güvenli Supabase Auth oturumu, akademik dashboard ve CRUD akışları, çalışma planı onayı, bildirim tercihleri, FCM/mock cihaz kaydı, deep link ve çevrimdışı okuma önbelleğiyle temel kullanılabilir sürüme ulaşmıştır. Kurulum ve güvenlik ayrıntıları [`docs/mobile.md`](docs/mobile.md) belgesindedir.

FAZ 8 ile ödev, sınav, ders programı, Google FreeBusy ve kullanıcı tercihlerini birleştiren deterministik çalışma planı; açık kullanıcı onayı ve yalnız onay sonrasında Calendar outbox entegrasyonu eklenmiştir. Ayrıntılar [`docs/study-planning.md`](docs/study-planning.md) belgesindedir.

FAZ 7 ile şifreli FCM token kasası, kanal bazlı idempotent e-posta/push dağıtımı, sessiz saat ve tercih denetimi ile WF-02/WF-03/WF-09 bildirim akışları eklenmiştir. Canlı credential olmadan mock doğrulama ve kurulum ayrıntıları [`docs/notifications.md`](docs/notifications.md) belgesindedir.

FAZ 5 ile iki aşamalı Telegram hesap bağlantısı, Türkçe komutlar ve açık callback onaylı doğal dil assignment/exam akışı eklenmiştir. Canlı anahtar olmadan Telegram/OpenAI davranışı 11 fixture ve yerel mock sunucuyla sınanır; ayrıntılar [`apps/telegram-bot/README.md`](apps/telegram-bot/README.md) ve [`n8n/README.md`](n8n/README.md) belgelerindedir.

AkademikZihin; üniversite öğrencisinin ders, ödev, sınav, çalışma planı ve ders materyallerini tek merkezden yönetmesine yardımcı olacak yapay zekâ destekli kişisel akademik asistandır.

Bağlayıcı kapsam, faz sırası ve kabul ölçütleri [`PROJECT_PLAN.md`](PROJECT_PLAN.md) dosyasındadır.

## Faz durumu

**FAZ 7 — E-posta ve mobil bildirim altyapısı uygulanmıştır.** Tarayıcı ham FCM tokenına veya provider secretlarına erişemez; kanal sonuçları ve retry durumu ayrı kaydedilir.

**FAZ 8 — Onaylı akıllı çalışma planı uygulanmıştır.** Taslaklar server-side uygunluk kontrolünden geçer; AI doğrudan veritabanına, onaya veya takvime yazamaz.

## Monorepo yapısı

```text
apps/
├─ web/                 Next.js 16 App Router
├─ mobile/              Flutter Android/iOS
└─ telegram-bot/        TypeScript başlangıç uygulaması
packages/
├─ shared-types/        Ortak API, sağlık ve generated veritabanı tipleri
├─ validation/          Zod ortam doğrulaması
├─ api-client/          Test edilebilir HTTP istemci temeli
└─ config/              Uygulama sabitleri
n8n/                    Workflow export alanı ve belgeler
supabase/               CLI config, migration, pgTAP testleri ve boş seed
infrastructure/         Docker, nginx ve platformlar arası scriptler
docs/                   Mimari, güvenlik, test ve geliştirme belgeleri
tests/                  Gelecek çapraz bileşen testleri
```

## Gereksinimler

- Node.js 24 LTS (`.nvmrc`: 24.18.0; asgari yerel uyumluluk 24.14.0)
- pnpm 11.13.0
- Flutter 3.41.1 ve Dart 3.11
- Docker Desktop ve Docker Compose
- Supabase CLI 2.109.1 (workspace dev dependency olarak kurulur)
- Git

## Kurulum

```powershell
corepack enable
corepack prepare pnpm@11.13.0 --activate
pnpm install
flutter pub get --directory apps/mobile
```

Gerçek `.env` veya secret oluşturmak Node.js testleri için gerekmez. Ortam sözleşmesi kökteki `.env.example` dosyasındadır.

Supabase veritabanı:

```powershell
pnpm db:start
pnpm db:reset
pnpm db:lint
pnpm db:test
pnpm db:types:check
```

Yerel API `http://127.0.0.1:54321`, PostgreSQL `127.0.0.1:54322`, Studio `http://127.0.0.1:54323` ve Mailpit `http://127.0.0.1:54324` adresindedir. Ayrıntılar [`supabase/README.md`](supabase/README.md) içindedir.

## Uygulamaları çalıştırma

Web:

```powershell
pnpm dev:web
```

`http://localhost:3000` adresini açın.

Telegram bot iskeleti:

```powershell
pnpm dev:bot
```

Bu komut Telegram ağına bağlanmaz ve token kullanmaz.

Flutter:

```powershell
Set-Location apps/mobile
flutter run
```

n8n:

```powershell
./infrastructure/scripts/start-n8n.ps1
```

Script encryption key'i maskeli olarak ister. Editör `http://localhost:5678` adresinde açılır. İlk girişte yerleşik owner hesabı oluşturulur.

Workflow kaynakları ve güvenli runtime credential kurulumu için [`n8n/README.md`](n8n/README.md) belgesini izleyin. Browser n8n'e doğrudan bağlanmaz; geliştirme bağlantı testi `/settings/integrations` sayfasındadır.

## Kalite komutları

```powershell
pnpm check:env
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Bileşen bazlı komutlar ve Windows/POSIX talimatları [`docs/local-development.md`](docs/local-development.md) içinde açıklanır.

## Ortam değişkenleri

- `APP_ENV`, `APP_URL` ve `APP_TIMEZONE` web/bot ortam sözleşmesini oluşturur.
- `N8N_ENCRYPTION_KEY` gerçek n8n başlatılırken zorunludur ve en az 32 karakter olmalıdır.
- Supabase alanları gerçek değer içermeyen istemci, sunucu ve CLI sözleşmeleridir; yerel değerler `supabase status` çıktısından çalışma anında alınır.
- Hata mesajları yalnızca eksik/geçersiz alan adlarını gösterir; değerleri yazmaz.

## Güvenlik

- Gerçek `.env`, token, parola, credential export'u ve kişisel veri Git'e eklenmez.
- n8n yalnızca `127.0.0.1:5678` üzerinde yayınlanır ve kalıcı Docker volume kullanır.
- Güncel n8n v2 yerleşik owner hesabını kullanır; eski basic auth değişkenleri container'a aktarılmaz.
- Bütün kişisel Supabase tablolarında RLS ve kullanıcı sahipliği politikaları etkindir.
- Ders ilişkilerinde composite foreign key, RLS'den bağımsız olarak kullanıcılar arası bağ kurulmasını engeller.
- FAZ 2 hiçbir gerçek Telegram, Google, OpenAI veya Firebase bağlantısı kurmaz; uzak Supabase migration deployment yapmaz.

Katkı kuralları için [`CONTRIBUTING.md`](CONTRIBUTING.md), güvenlik ilkeleri için [`docs/security.md`](docs/security.md) dosyasına bakın.
