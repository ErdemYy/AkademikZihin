# AkademikZihin Web

## Google Calendar iki yönlü senkronizasyonu

`/settings/integrations` Google OAuth, outbound/inbound durum, tam/artımlı sync isteği, push/polling bilgisi ve incremental FreeBusy iznini sunar. `/settings/integrations/google-calendar/conflicts` güvenli snapshot'larla açık onaylı çözüm ekranıdır. OAuth callback, token kasaları, push receiver ve `/api/internal/calendar/connections/*` gateway'leri server-only'dir. Kişisel etkinlik ayrıntısı, sync token, channel token veya provider hata gövdesi tarayıcıya gönderilmez. Yerel ve production kurulumu için [`../../docs/google-calendar.md`](../../docs/google-calendar.md) belgesine bakın.

## Telegram bağlantı ekranı

`/settings/integrations`, oturum kullanıcısının kendi bağlantısını RLS ile gösterir. Server action 192-bit tek kullanımlık kod üretir, yalnız SHA-256 hash'i RPC'ye yollar ve `t.me` deep linkini bir kez döndürür. Bot `/start` sonrası bağlantı `pending` görünür; kullanıcı görünen hesabı onaylar/reddeder veya aktif bağlantıyı confirmation dialog ile kaldırır. Formdan `user_id` ya da Telegram ID kabul edilmez.

Next.js 16 App Router, React 19, strict TypeScript ve Supabase SSR tabanlı FAZ 3 web uygulamasıdır.

## Yerel başlangıç

Kök dizinden Docker Desktop açıkken:

```powershell
pnpm install --frozen-lockfile
pnpm db:start
pnpm db:reset
pnpm dev:web
```

`pnpm dev:web`, `supabase status -o env` çıktısındaki yerel URL ve anahtarları yalnızca alt sürecin ortamına aktarır; dosyaya yazmaz. Uygulama `http://localhost:3000`, Mailpit `http://127.0.0.1:54324` adresindedir.

İstenirse `.env.example`, Git tarafından ignore edilen kişisel bir `.env.local` için alan listesi olarak kullanılabilir. Değerler `pnpm exec supabase status -o env` çıktısından eşlenir; `.env.local` commit edilmez. Bu depo ve standart komutlar `.env.local` gerektirmez ve otomatik oluşturmaz.

## Route yapısı

- Genel: `/`, `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`
- Auth callback: `/auth/callback`, `/auth/confirm`
- Korumalı: `/dashboard`, `/courses`, `/courses/[id]`, `/schedule`, `/assignments`, `/exams`, `/settings`, `/settings/integrations`, `/settings/integrations/google-calendar/conflicts`

Next.js `proxy.ts`, Supabase tokenını yeniler; korumalı route'ları oturumsuz kullanıcılar için login sayfasına yönlendirir. Sayfa ve server action katmanı ayrıca güncel kullanıcıyı `getUser()` ile doğrular.

## Feature yapısı

`src/features/{auth,courses,schedule,assignments,exams,settings,dashboard}` altında her alanın Zod şeması, server action'ı, server-only sorgusu ve form bileşeni ayrılır. Mutation kuralları:

- `user_id`, sistem alanları ve entegrasyon alanları formdan alınmaz.
- Kullanıcı kimliği doğrulanmış oturumdan türetilir.
- İlişkili ders sahipliği mutation öncesinde kontrol edilir; RLS ve composite FK ikinci savunma katmanıdır.
- Supabase/SQL ayrıntıları kullanıcı mesajlarına taşınmaz.
- Tüm veri tipleri `@akademikzihin/shared-types` içindeki generated `Database` tipinden gelir; elle `any` kullanılmaz.

## Auth e-postaları

Kayıt doğrulaması yerel yapılandırmada kapalıdır. Şifre sıfırlamayı test etmek için `/auth/forgot-password` formunu gönderin, Mailpit'te e-postayı açın ve bağlantıyı izleyin. E-posta internete çıkmaz.

## Testler

```powershell
pnpm --filter @akademikzihin/web test
pnpm --filter @akademikzihin/web test:integration
pnpm --filter @akademikzihin/web test:e2e
pnpm --filter @akademikzihin/web typecheck
pnpm --filter @akademikzihin/web build
```

Integration ve E2E testleri yerel Supabase ister. Test kullanıcıları `example.invalid` adresleriyle çalışma anında üretilir ve service role yalnızca Node test yardımcısında kullanılarak sonunda silinir; browser bundle'a aktarılmaz.

## n8n server-only istemcisi

`src/lib/automation` env doğrulama, canonical JSON/SHA-256, HS256 JWT, standart request üretimi, timeout ve response schema doğrulamasını içerir. `/settings/integrations` server action'ı kullanıcı ID'sini argüman olarak kabul etmez; Supabase oturumundan türetir. Browser yalnız form action sonucundaki durum, zaman ve request ID'yi görür; webhook URL'si, JWT ve server secret görünmez.
