# AkademikZihin

Üniversite öğrencilerinin ders, ödev, sınav, odak oturumu ve akademik
materyallerini tek yerde yönetmesine yardımcı olan; Telegram, Google Calendar,
e-posta ve kaynak gösteren yapay zekâ akışlarını güvenli onay mekanizmalarıyla
birleştiren kişisel akademik asistan.

> Durum: FAZ 0–20 uygulanmıştır. Üretim altyapısı yerel olarak prova edilmiş,
> ancak gerçek VPS/alan adı/production credential sağlanmadığı için canlı
> dağıtım yapılmamıştır.

![AkademikZihin dashboard](docs/portfolio/screenshots/dashboard.png)

## Neyi çözüyor?

Öğrencinin akademik bilgileri farklı uygulamalara dağılır: LMS/e-posta
duyuruları, takvim, mesajlaşma, PDF notları ve kişisel çalışma planı. Bu
parçalanma teslim kaçırma, çakışan plan ve kaynak doğrulanamayan AI cevabı
üretir. AkademikZihin bu kaynakları ortak, kullanıcı sahipli bir veri modelinde
toplar; otomasyon ve AI önerilerini doğrudan yazmak yerine taslak/onay
sınırından geçirir.

## Öne çıkan özellikler

- Ders, program, ödev, sınav, not, devam ve hedef yönetimi
- Çakışma kontrollü, açık onaylı haftalık çalışma planı
- Pomodoro/odak oturumu ve çalışma geçmişi
- Belge yükleme, özet, quiz ve aralıklı tekrar kartları
- İzin kontrollü RAG ve sayfa/chunk kaynak gösterimi
- Telegram doğal dil komutları ve callback onayı
- Çift yönlü Google Calendar, FreeBusy ve conflict yönetimi
- Akademik e-posta analizi; yalnız onaydan sonra kayıt oluşturma
- E-posta/push bildirimleri, sessiz saatler ve idempotent delivery
- Haftalık akademik raporlar ve deterministik analitik
- Veri dışa aktarma, gecikmeli hesap silme, audit ve retention
- Flutter Android/iOS istemcisi ve çevrimdışı okuma önbelleği

## Çalışan ekranlar

| Çalışma planı | Analitik |
|---|---|
| ![Çalışma planı](docs/portfolio/screenshots/study-plan.png) | ![Analitik](docs/portfolio/screenshots/analytics.png) |

| Telegram | Google Calendar |
|---|---|
| ![Telegram](docs/portfolio/screenshots/telegram.png) | ![Google Calendar](docs/portfolio/screenshots/google-calendar.png) |

Diğer gerçek uygulama çıktıları:
[`documents`](docs/portfolio/screenshots/documents.png),
[`quiz`](docs/portfolio/screenshots/quiz.png),
[`flashcards`](docs/portfolio/screenshots/flashcards.png),
[`RAG`](docs/portfolio/screenshots/rag.png),
[`güvenlik`](docs/portfolio/screenshots/security.png),
[`responsive web`](docs/portfolio/screenshots/mobile.png).

## Mimari

```mermaid
flowchart LR
  U["Öğrenci"] --> W["Next.js Web"]
  U --> M["Flutter Mobil"]
  U --> T["Telegram Bot"]
  W --> S["Supabase Auth + Postgres + Storage"]
  M --> S
  T --> N["n8n Workflow Katmanı"]
  W --> N
  N --> S
  N --> G["Google Calendar"]
  N --> P["E-posta / Push Sağlayıcıları"]
  W --> A["AI Sağlayıcı Soyutlaması"]
  A --> S
```

Temel ilke: tarayıcı ve mobil istemci yalnız kullanıcı oturumuyla çalışır;
service-role, provider secretları ve OAuth tokenları server-side/özel şemada
kalır. Ayrıntılı yedi diyagram için
[`architecture-overview.md`](docs/portfolio/architecture-overview.md) belgesine
bakın.

## Teknoloji yığını

- Next.js 16, React 19, TypeScript 6, Tailwind CSS
- Supabase Auth, PostgreSQL 17, RLS, Storage ve pgTAP
- n8n 2.29, imzalı webhooklar ve idempotent workflow tasarımı
- Flutter 3.41 / Dart 3.11
- Playwright, Vitest, k6, Axe ve Flutter Test
- Docker Compose, Caddy, Prometheus, Alertmanager ve Grafana

## Hızlı başlangıç

Gereksinimler: Node.js 24 LTS, pnpm 11.13, Docker Desktop, Flutter 3.41.

```powershell
corepack enable
corepack prepare pnpm@11.13.0 --activate
pnpm install --frozen-lockfile
pnpm db:start
pnpm db:reset
flutter pub get --directory apps/mobile
```

Gerçek `.env` gerekmez. Ortam sözleşmesi kökteki
[`env.example`](.env.example) dosyasındadır; secret içeren gerçek dosyalar Git
dışında tutulur.

Web:

```powershell
pnpm dev:web
```

Mobil:

```powershell
Set-Location apps/mobile
flutter run
```

n8n yerel başlangıç:

```powershell
./infrastructure/scripts/start-n8n.ps1
```

Tam kurulum ayrıntıları:
[`local-development.md`](docs/local-development.md),
[`database.md`](docs/database.md) ve
[`infrastructure/production/README.md`](infrastructure/production/README.md).

## Kalite ve test

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm db:verify
pnpm --filter @akademikzihin/web test:integration
pnpm test:e2e
pnpm test:performance:smoke
pnpm security:scan
```

Son doğrulanan ölçümler:

- 17 migration, `public` + `private` şemalarında 79 uygulama tablosu
- 26 sürümlenmiş n8n workflow'u
- 44 web sayfası ve 21 route handler
- 18 mobil kullanıcı ekranı
- 563 pgTAP assertion'ı
- 133 Vitest testi, 23 entegrasyon testi ve 20 Flutter testi
- k6: 174 istek, `%0` hata, `p95 47,19 ms`
- dashboard production smoke: `370 ms`
- release APK: `52,71 MiB`, SHA-256
  `cec1d7a19743dc83a19c036b050b3607215eb089cca35d14cda6f544f842f999`

Bağlam ve sınırlar:
[`measured-results.md`](docs/portfolio/measured-results.md).

## Güvenlik yaklaşımı

- Tüm kişisel tablolarda RLS ve kullanıcı sahipliği
- Composite foreign key'lerle kullanıcılar arası ilişki engeli
- Kısa ömürlü JWT, nonce, replay koruması ve idempotency
- OAuth/token kasalarında şifreleme ve sürümlü anahtar rotasyonu
- AI için şema doğrulama, prompt-injection işaretleme ve açık onay
- Dosya türü/boyut/hash doğrulama; private storage
- CSP, rate limit, audit, data export, retention ve gecikmeli deletion
- Production n8n editörü yalnız özel ağ/Tailscale üzerinden
- Secret taraması; depoda gerçek `.env` veya credential yok

[`security.md`](docs/security.md),
[`threat-model.md`](docs/threat-model.md) ve
[`privacy-and-retention.md`](docs/privacy-and-retention.md) ayrıntıları içerir.

## Portföy ve demo

- [Vaka çalışması](docs/portfolio/case-study.md)
- [90 saniyelik demo senaryosu](docs/portfolio/demo-script.md)
- [Teknik kararlar](docs/portfolio/technical-decisions.md)
- [Problemler ve çözümler](docs/portfolio/challenges-and-solutions.md)
- [Mülakat konuşma notları](docs/portfolio/interview-talking-points.md)
- [Ürün yol haritası](docs/portfolio/product-roadmap.md)
- [Ürün backlog'u](docs/portfolio/product-backlog.md)

## Üretim durumu

Production Compose, Caddy HTTPS, yedek/restore, monitoring ve manuel onaylı
deployment workflow'u yerel olarak doğrulanmıştır. Canlı URL yoktur. Gerçek
dağıtım için VPS, DNS, Supabase production bağlantısı, OAuth/provider
credential'ları ve alarm alıcısı gereklidir.

## Lisans

Bu portföy deposu şu anda **All Rights Reserved / proprietary** olarak
işaretlenmiştir. Kaynak kodu görüntülemek otomatik yeniden kullanım izni
vermez. Açık kaynak yayını öncesi MIT/Apache-2.0 seçimi ve dependency lisans
incelemesi yeniden yapılmalıdır. Ayrıntı:
[`license-decision.md`](docs/portfolio/license-decision.md).
