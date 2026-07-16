# Test Stratejisi

## FAZ 18 güvenilirlik paketi

- [E2E test matrisi](testing/e2e-test-matrix.md)
- [Performans raporu](testing/performance-report.md)
- [Güvenlik regresyon raporu](testing/security-regression-report.md)
- [Mobil smoke raporu](testing/mobile-smoke-report.md)

## FAZ 8 test matrisi

- Unit: ağırlıklı öncelik, günlük limit, büyük iş bölme, course/FreeBusy çakışması, geçmiş tarih, AI invalid/timeout ve deterministik fallback.
- pgTAP: RLS/FORCE RLS, request idempotency/claim, onaysız plan, split blok, composite sahiplik ve onay sonrası Calendar outbox.
- E2E: tercihler, plan oluşturma, çakışma görünümü, Axe/console ve onay lifecycle'ı.
- n8n: WF-04 schedule, Supabase minimum seçimi, workflow JWT, server gateway ve WF-12 bağı.

## FAZ 7 test matrisi

- pgTAP: tablo/RLS/FORCE RLS, browser grant sınırı, idempotency, atomik claim, partial completion ve şifreli cihaz upsert'i.
- Vitest: e-posta ve FCM başarı/429/timeout/5xx, invalid token, AES-GCM AAD, escaped HTML, sessiz saat, tercihler, backoff ve gateway JWT.
- n8n: WF-02/03/09 schedule, credential, endpoint ve WF-12 bağlantısı.
- Ortak kontroller: typecheck, build, lint, format, audit, workflow drift ve secret taraması.

## FAZ 6B test matrisi

- 60 pgTAP kontrolü: tablo/indeks/constraint, RLS/FORCE RLS/grant, OAuth state tüketimi, token vault sınırı, outbox, claim, retry, revoke ve iki kullanıcı izolasyonu.
- Unit: PKCE/state/scope/redirect, AES-256-GCM/tamper, entity-event mapping, RRULE, deterministik ID/hash, retry jitter, JWT claim ve redaction.
- Mock Google integration: gerçek HTTP OAuth/token/Calendar endpointleri; refresh rotation, `invalid_grant`, response-loss recovery, ETag 412, 429, 503 ve timeout.
- Playwright: kayıt ve Google OAuth bağlantısı, ders/program/ödev/sınav giden sync, durum/link erişilebilirliği, tekrar deneme ve revoke; desktop Chromium ve Pixel 7.
- n8n: `pnpm n8n:test:calendar-outbound` WF-10A source/import/readiness, JWT credential referansı, server-only gateway ve secret taramasını doğrular.
- CI: browser static bundle ve workflow export'larında server secret/token marker taraması yapılır.
- Toplam 240 pgTAP kontrolü: yeni state/conflict/watch/busy tabloları, FORCE RLS/GRANT, sync lock, encrypted token, 410 temizliği, push duplicate ve iki kullanıcı izolasyonu.
- Unit/integration: exact syncToken pagination parametreleri, final-page token, 410, cancelled, ETag 412, safe mapping hash, recurring ayrımı, CalendarList/FreeBusy gizliliği, watch/stop ve JWT workflow claim'leri.
- Playwright: outbound sonrası tam inbound, polling kartı, conflict route/aksiyonları, axe, console hatası ve mock Google akışı. Desktop Chromium ve mevcut responsive Pixel 7 paketi korunur.
- n8n: WF-10B/C/D schedule, minimum Supabase seçimi, workflow-specific JWT, internal gateway, WF-12 ve workflow token taraması.

Canlı Google testi varsayılan kalite kapısının parçası değildir; yalnız ayrı development OAuth credential'ı ve açık operatör onayıyla smoke test olarak yürütülür ve mock sonucu canlı test diye raporlanmaz.

## FAZ 5 test matrisi

- 50 yeni pgTAP kontrolü: RLS/grant, iki aşamalı link, token hash, private chat, update/callback idempotency ve atomik entity davranışı.
- Bot unit testleri: update/command/callback, bigint ID, deep link/token/hash, HTML/chunk, ders eşleşmesi, AI schema, ön izleme, UTC dönüşümü, rate limit ve redaksiyon.
- 11 fixture: start, komut, assignment/exam, grup/non-text, confirm/reject/expired ve duplicate.
- Mock Telegram API: `getMe`, command/webhook işlemleri, send/edit/answer/delete; 403/429/timeout.
- Mock OpenAI parser: assignment/exam, belirsiz tarih, ders yok/çoklu, unknown, refusal, invalid, timeout ve rate limit.
- `pnpm n8n:test:telegram`: sahte secret reddi, private-chat sınırı ve duplicate update.

Canlı Telegram/OpenAI testi yalnız development secretları ve public HTTPS varsa çalıştırılır; mock sonucu canlı smoke olarak raporlanmaz.

## İlke

Her faz küçük, tekrarlanabilir ve riskine uygun kontrollerle tamamlanır. Çalıştırılan komutlar ve sonuçları faz sonu raporunda kaydedilir.

## Katmanlar

- **Web:** unit, component, API integration ve end-to-end testleri.
- **Flutter:** unit, widget ve integration testleri.
- **Supabase:** migration, constraint, indeks, policy ve kullanıcılar arası RLS izolasyonu.
- **n8n:** başarılı akış, eksik/geçersiz veri, yetkisiz webhook, AI JSON hatası, timeout, tekrar istek, retry sınırı ve entegrasyon hatası.
- **Güvenlik:** secret taraması, bağımlılık taraması, yetkisiz erişim ve dosya yükleme kontrolleri.

## Kritik uçtan uca kabul akışı

```text
Telegram doğal dil mesajı
→ AI ayrıştırma
→ kullanıcı onayı
→ Supabase kayıt
→ Google Calendar kayıt
→ e-posta ve mobil bildirim planlama
→ web ve mobilde görünme
```

Bu akış tamamlanmadan proje temel MVP seviyesinde kabul edilmez.

## FAZ 1 komutları

Kökten çalıştırılan kalite kapıları:

```text
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Node testleri web başlangıç ekranını, bot başlangıç/ortam hatasını, validation güvenli hata davranışını ve API istemci yanıtlarını kapsar. Flutter widget testleri ana ekranı ve açık/koyu tema tanımını doğrular.

CI, Node.js ve Flutter işlerini ayrı çalıştırır. Gerçek secret kullanılmaz; yalnızca güvenli APP test değerleri işlem ortamında tanımlanır.

## FAZ 2 database testleri

`supabase/tests/academic_core.test.sql` bir transaction içinde iki ana geçici Auth kullanıcısı ve idempotency için üçüncü bir fixture oluşturur; sonunda rollback yapar. Toplam 56 pgTAP kontrolü şunları kapsar:

- Auth → profil → bildirim tercihi provisioning ve e-posta senkronizasyonu
- profil, ders, program, ödev, sınav ve tercih RLS izolasyonu
- anon select/insert reddi ve explicit grant durumu
- difficulty, kredi, gün/saat, status, yüzde ve sınav türü constraint'leri
- üç composite sahiplik foreign key'i
- ödev `completed_at` ve bütün `updated_at` trigger davranışları
- partial açık görev indeksi ve altı tabloda RLS durumu

Kökten tekrarlanabilir doğrulama:

```text
pnpm db:start
pnpm db:reset
pnpm db:lint
pnpm db:test
pnpm db:types:check
```

CI `database` işi uzak Supabase secret'ı olmadan yalnızca gerekli yerel PostgreSQL container'ını başlatır. Generated tip kontrolü dosyanın migration şemasıyla birebir güncel kalmasını zorunlu kılar.

## FAZ 3 web testleri

- `pnpm --filter @akademikzihin/web test`: Zod şemaları, UTC dönüşümü, hata eşleme, durum geçişleri, filtre/özet yardımcıları ile yedi ortak/form bileşeni.
- `pnpm --filter @akademikzihin/web test:integration`: gerçek yerel Auth ve Data API üzerinde kayıt, provisioning, giriş, akademik CRUD, completion trigger, Mailpit ve iki kullanıcı RLS izolasyonu.
- `pnpm --filter @akademikzihin/web test:e2e`: Chromium'da kayıt → ders → program → ödev → sınav → dashboard → çıkış; ayrıca 1280×720 masaüstü ve Pixel 7 mobil projelerinde tema/axe kontrolü.

Integration/E2E öncesinde `pnpm db:start && pnpm db:reset` çalıştırılır. Kullanıcılar benzersiz `example.invalid` adresleriyle oluşturulur; test sonu admin cleanup yalnızca yerel Node yardımcısında çalışır. E2E console `error` olaylarını toplar ve axe ihlallerini sıfır bekler. Şifre sıfırlama testi Mailpit HTTP API'sinde alıcıyı doğrular; gerçek e-posta gönderilmez.

## FAZ 4 otomasyon testleri

- Unit: canonical JSON/SHA-256, JWT claim/TTL, UUID/idempotency, request-response Zod, timestamp sınırları, HTTP hata eşleme ve recursive redaction.
- Database: `automation_foundation.test.sql` içindeki 35 kontrol; tablolar, RLS/FORCE RLS, grant/execute reddi, indeksler, created/duplicate/conflict/replay ve constraint'ler.
- Gerçek n8n: `pnpm n8n:test` production webhook üzerinden success, duplicate, payload conflict, nonce replay, eski timestamp ve missing/bad signature/expired/wrong issuer/audience/subject/jti/alg none negatiflerini doğrular.
- Error workflow: `pnpm n8n:test:error`, publish edilmiş WF-TEST workflow'unda `Stop And Error` üretir, WF-12 automatic Error Trigger execution'ını ve sanitize `failed` DB logunu doğrular, fixture'ı unpublish eder.
- E2E: `E2E_N8N_MODE=online` authenticated integration kartı, request ID, console ve axe kontrolü; `offline` n8n-down Türkçe güvenli hata. Desktop Chrome ve Pixel 7 projeleri çalışır.
- CI `automation` job'u local Supabase + n8n kurar, runtime credential import eder, publish/readiness, test/error/drift/secret scan ve E2E çalıştırır; başarısızlıkta yalnız sanitize container logu verir.
# Mobil FAZ 9

`flutter test` auth, dashboard, ödev/sınav formu, tamamlama, plan onayı, FCM mock kayıt/yenileme, deep link, çevrimdışı cache/mutation hatası, empty/error, tema ve büyük text scale senaryolarını kapsar. Android artifact kapısı `flutter build apk --debug` komutudur.
