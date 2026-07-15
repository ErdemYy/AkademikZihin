# Değişiklik Günlüğü

Bu projedeki kayda değer değişiklikler bu dosyada belgelenir. Biçim [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) yaklaşımını izler ve sürüm etiketleri [Semantic Versioning](https://semver.org/lang/tr/) ilkelerine göre planlanır.

## [Unreleased]

### Added

- FAZ 6B şifreli `nextSyncToken`, sayfalı full/incremental inbound sync, 410 full-sync recovery ve tek-worker state lock'u eklendi.
- Güvenli üç yönlü hash karşılaştırması, loop suppression, ETag/recurring/remote-delete çakışmaları ve açık onaylı çözüm ekranı eklendi.
- Doğrulanmış Google push receiver, yeni-kanal-önce yenileme, polling fallback ve raw channel token saklamayan watch metadata'sı eklendi.
- Artımlı `calendar.freebusy` + `calendar.calendarlist.readonly` izni, kullanıcı kaynak seçimi ve yalnız UTC busy aralıklarını tutan kısa cache eklendi.
- WF-10B/WF-10C/WF-10D, pagination/410/cancelled/watch/FreeBusy mock'ları, 240 senaryolu pgTAP paketi ve genişletilmiş unit/integration/E2E/CI kontrolleri eklendi.

- FAZ 6A Google OAuth Authorization Code + PKCE, minimum `calendar.app.created` scope ve AES-256-GCM token vault eklendi.
- Kullanıcı/takvim/etkinlik metadata tabloları, transactional outbox, atomik claim/retry RPC'leri ve 60 senaryolu pgTAP paketi eklendi.
- WF-10A outbound dispatcher, kısa ömürlü JWT internal gateway, deterministik event ID, ETag conflict ve retry/backoff davranışı eklendi.
- Ders programı, ödev ve sınav ekranlarına senkronizasyon durumu/yeniden deneme; mock Google entegrasyon ve Playwright testleri eklendi.

- FAZ 5 iki aşamalı Telegram bağlantısı, private-chat sınırı ve hash tabanlı link/callback tokenları eklendi.
- Telegram bağlantı/update/pending action ve raw içerik tutmayan AI metadata tabloları ile atomik RPC'ler eklendi.
- WF-05 Telegram Update Receiver, WF-06 Structured Academic Task Parser, WF-07 Command Router ve WF-08 Confirmation Handler eklendi.
- Typed Telegram araçları, strict akademik görev şeması, 11 fixture, Telegram/OpenAI mock sunucusu ve 50 pgTAP testi eklendi.

- FAZ 4 server-only n8n automation client, HS256 JWT claim standardı ve standart request/response sözleşmesi eklendi.
- `automation_requests`, `workflow_logs` ve private nonce ledger migration/RPC/RLS katmanı eklendi.
- WF-00 Secure Integration Ping, WF-12 Error Handler ve kontrollü hata test fixture'ı eklendi.
- Deterministic n8n validate/import/export/publish/deactivate/readiness/test/drift araçları eklendi.
- `/settings/integrations` bağlantı kartı, unit/pgTAP/n8n/Playwright testleri ve CI `automation` job'u eklendi.

- FAZ 3 kayıt, giriş, çıkış ve yerel Mailpit şifre sıfırlama akışları eklendi.
- Korumalı dashboard, ders/ders ayrıntısı, haftalık program, ödev, sınav ve ayar route'ları eklendi.
- Zod doğrulamalı ve oturum sahibinden `user_id` türeten server action/data-access modülleri eklendi.
- Açık/koyu/sistem tema, responsive uygulama kabuğu ve erişilebilir ortak UI durumları eklendi.
- Vitest unit/component, yerel Supabase integration ve Playwright E2E/axe test katmanları eklendi.

- FAZ 2 Supabase CLI yapılandırması ve PostgreSQL 17 yerel geliştirme altyapısı eklendi.
- Profil, ders, haftalık program, ödev, sınav ve bildirim tercihi tablolarını kuran migration eklendi.
- Auth provisioning, zaman damgası/ödev trigger'ları, explicit grant'lar ve RLS politikaları eklendi.
- Kullanıcılar arası ders bağlantısını engelleyen composite sahiplik foreign key'leri eklendi.
- 56 senaryolu pgTAP database test paketi ve ayrı CI database işi eklendi.
- Generated Supabase TypeScript tipleri ve Next.js 16 SSR browser/server/proxy/Auth yardımcıları eklendi.
- Veritabanı, güvenlik, test ve yerel geliştirme belgeleri FAZ 2 için güncellendi.

- pnpm workspace tabanlı FAZ 1 monorepo altyapısı eklendi.
- Next.js web, Flutter mobil ve TypeScript Telegram bot başlangıç uygulamaları eklendi.
- Ortak tip, doğrulama, API istemci ve yapılandırma paketleri eklendi.
- Sabitlenmiş n8n Docker Compose servisi, kalıcı volume ve platformlar arası scriptler eklendi.
- ESLint, Prettier, TypeScript, Vitest, Flutter lint/test ve GitHub Actions CI altyapısı eklendi.
- Yerel geliştirme, bileşen çalıştırma ve test belgeleri eklendi.
- Next.js transitif PostCSS bağımlılığı güvenlik yaması içeren sürüme sabitlendi.
- Ana proje planı depo köküne eklendi.
- FAZ 0 proje tanıtımı, katkı kuralları ve dokümantasyon başlangıcı oluşturuldu.
- Monorepo, Supabase, n8n ve AI sağlayıcı soyutlaması için ADR'ler eklendi.
- Güvenli ortam değişkeni sözleşmesi, satır sonu ve ignore kuralları eklendi.
- Issue ve pull request şablonları eklendi.

[Unreleased]: https://github.com/OWNER/REPOSITORY/compare/HEAD
