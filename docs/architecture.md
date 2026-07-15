# Sistem Mimarisi

## FAZ 8 planlama sınırı

Browser idempotent üretim isteği ve açık onay dışında plan verisi yazmaz. Next.js deterministik planlayıcı akademik veriler, ders aralıkları ve privacy-safe FreeBusy bloklarını birleştirir; doğrulanmış taslak atomik RPC ile kaydedilir. Takvim outbox yalnız kullanıcı onay RPC'sinde açılır. Ayrıntı: [`study-planning.md`](study-planning.md).

## FAZ 7 bildirim sınırı

n8n yalnız kısa ömürlü workflow JWT'siyle Next.js bildirim gateway'ini tetikler. Atomik claim, tercih/sessiz saat kontrolü, provider erişimi ve token çözme server katmanındadır. Ham push tokenı private şifreli kasadan çıkıp yalnız FCM isteğinde bellekte kullanılır. Kanal idempotency ayrı delivery kaydıyla korunur. Ayrıntı: [`notifications.md`](notifications.md).

## FAZ 6B Google Calendar sınırı

Akademik CRUD aynı transaction'da WF-10A outbox işi üretir. WF-10B yalnız ayrı AkademikZihin takviminde tam/artımlı inbound sync yapar; WF-10C watch lifecycle'ı, WF-10D seçili kaynakların FreeBusy cache'ini yönetir. n8n yalnız kimlik ve kısa ömürlü JWT taşır; access/refresh/sync/channel tokenları Next.js + private vault sınırından çıkmaz. Push yalnız doğrulanmış sync tetikleyicisidir ve polling fallback'i kaldırmaz. ETag/base-local-remote hash karşılaştırması otomatik overwrite'ı, suppression hash'i sync loop'unu engeller. Ayrıntı: [`google-calendar.md`](google-calendar.md).

## FAZ 5 Telegram görev akışı

```text
Web oturumu → süreli link hash RPC → t.me deep link
Private /start → WF-05 secret + idempotency → WF-07 claim → pending connection
Web açık onayı → active connection
Doğal dil → WF-06 strict AI draft → deterministic validation → preview
Callback → WF-08 → atomic assignment/exam insert
```

Telegram delivery ve AI provider sınırları n8n credential store arkasındadır. `apps/telegram-bot` yalnız typed API/kurulum araçları ve mock test sunar; normal runtime DB yazmaz. Model çıktısı komut değildir ve doğrudan mutation yapamaz.

## Amaç

Bu belge AkademikZihin'in bileşen sınırlarını ve veri akışını özetler. Ayrıntılı kapsam ve fazlama için kökteki [`PROJECT_PLAN.md`](../PROJECT_PLAN.md) ana kaynaktır.

## Üst düzey görünüm

```text
Web (Next.js) ───────┐
Mobil (Flutter) ─────┼─> Kimlik doğrulama / API ─> Supabase PostgreSQL + Storage
Telegram Bot ────────┘                 │
                                      └─> n8n iş akışları
                                           ├─> AI sağlayıcısı
                                           ├─> Google Calendar
                                           ├─> E-posta / FCM
                                           └─> Telegram Bot API
```

## Sorumluluklar

- **Web ve mobil:** arayüz, kimlik doğrulama, form doğrulama, kullanıcı onayı ve durum gösterimi.
- **Supabase:** kalıcı veri, Auth, Storage, RLS, gerçek zamanlı güncellemeler ve audit verileri.
- **n8n:** zamanlanmış işler, dış servis entegrasyonları, retry, bildirim ve AI orkestrasyonu.
- **AI katmanı:** doğal dil ayrıştırma ve içerik üretimini sağlayıcıdan bağımsız, yapılandırılmış sözleşmelerle sunma.

## Temel sınırlar

- Kullanıcıya ait sorgular kimlik bağlamından türetilen `user_id` ile sınırlandırılır.
- Kritik değişiklikler kullanıcı onayı olmadan kalıcılaştırılmaz.
- Tarih-saatler veri katmanında UTC, arayüzde yerel saat olarak ele alınır; varsayılan saat dilimi `Europe/Istanbul`'dur.
- Entegrasyon hatası diğer bağımsız işlevleri durdurmamalıdır.
- Webhook ve tekrar deneyen işler idempotent olmalıdır.

## Karar kayıtları

- [ADR-0001: Monorepo yaklaşımı](decisions/0001-monorepo.md)
- [ADR-0002: Supabase veri ve kimlik katmanı](decisions/0002-supabase.md)
- [ADR-0003: n8n otomasyon motoru](decisions/0003-n8n.md)
- [ADR-0004: AI sağlayıcı soyutlaması](decisions/0004-ai-provider-abstraction.md)

## FAZ 1 uygulama yapısı

Monorepo pnpm workspace kullanır; ek bir task runner yoktur. Next.js web ve TypeScript bot ortak paketlere workspace bağımlılıklarıyla erişir. Flutter, Dart araç zinciri nedeniyle pnpm workspace dışında kalır ancak kök kalite komutlarına dahil edilir.

Ortak paketler `shared-types`, `validation`, `api-client` ve `config` sınırlarını uygular. Paketler uygulamalardan önce derlenir. n8n yalnızca Docker üzerinde, localhost'a bağlı ve kalıcı volume ile çalışır.

## FAZ 2 veri katmanı

Supabase CLI, PostgreSQL 17 tabanlı yerel veri katmanını yönetir. `auth.users` kaydı, private şemadaki dar kapsamlı trigger ile `profiles` ve `notification_preferences` kayıtlarını aynı transaction içinde oluşturur. Web katmanı `@supabase/ssr` ile browser, server ve Next.js 16 `proxy.ts` istemcilerini ayırır.

Kişisel veri akışı iki güvenlik katmanıyla korunur:

1. RLS ve explicit tablo grant'ları, authenticated kullanıcının yalnızca kendi satırına erişmesini sağlar.
2. `course_schedules`, `assignments` ve `exams` composite foreign key'leri `(course_id, user_id)` çiftini `courses(id, user_id)` ile eşleştirir; istemci veya service role yanlış sahiplik gönderse bile veritabanı ilişkiyi reddeder.

Şema ayrıntıları ve ER diyagramı [`database.md`](database.md) içindedir. FAZ 2 tam giriş arayüzü veya CRUD ekranı içermez.

## FAZ 3 web veri akışı

Browser Supabase istemcisi yalnızca kullanıcı oturumu gereken istemci etkileşimleri için anon anahtarla kurulur. Server Component, sorgu modülü ve server action'lar cookie-aware server istemcisini kullanır. Next.js 16 `proxy.ts`, her uygun istekte `getClaims()` ile tokenı doğrular/yeniler ve Supabase'in önerdiği cache başlıklarını korur. Veri okuma ve mutation sırasında `getUser()` ile taze kullanıcı kaydı alınır.

Route bileşenleri düzen ve sunumu, `features/*/queries.ts` server-only veri erişimini, `features/*/actions.ts` mutation ve yeniden doğrulamayı, Zod şemaları ise güven sınırı doğrulamasını üstlenir. Yazma akışı şöyledir:

```text
FormData → Zod → auth.getUser → sahiplik kontrolü → typed Supabase sorgusu → RLS → PostgreSQL
```

Dashboard; profil/saat dilimi, etkin ders sayısı, bugünün programı, açık ödevler ve yaklaşan sınavları paralel typed sorgularla üretir. Tarih-saatler PostgreSQL'de UTC tutulur; form değerleri IANA `Europe/Istanbul` ofseti `Intl.DateTimeFormat` ile hesaplanarak dönüştürülür.

## FAZ 4 güvenli otomasyon sınırı

Browser n8n'e hiçbir zaman doğrudan bağlanmaz. `/settings/integrations` server action'ı `auth.getUser()` ile kullanıcıyı, `profiles` ile locale/timezone'u alır; standart isteği kurup 60 saniyelik HS256 JWT üretir. Webhook URL'si, JWT ve credential değerleri React props'una veya browser bundle'ına girmez.

```text
Browser → Next.js server action → server-only automation client
        → JWT korumalı n8n production webhook
        → claim/body/timestamp doğrulama
        → Supabase RPC (credential store)
        → atomik idempotency + workflow logu
        → standart JSON response
```

WF-00 yalnız `integration.ping` operation'ını kabul eder. n8n'in JWT credential'ı imza/algoritmayı doğrular; workflow ayrıca `iss`, `aud`, `sub`, `jti`, TTL ve body/header eşleşmelerini denetler. WF-12 otomatik execution hatalarını maskeler ve kendisine error workflow bağlamayarak recursion'ı engeller.
