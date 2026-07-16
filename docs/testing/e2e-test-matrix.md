# E2E Test Matrisi

Son doğrulama: 16 Temmuz 2026

## Kritik ürün akışları

| Akış | Otomatik kanıt | Durum | Canlı / mock sınırı |
| --- | --- | --- | --- |
| Kayıt → akademik veri → plan onayı → çıkış | `academic-flow.spec.ts`, `academic-flow.test.ts` | Geçti | Yerel Supabase |
| Telegram → ayrıştırma → onay → DB | `telegram_ai_workflows.test.sql`, Telegram fixture testleri, `pnpm n8n:test:telegram` | Geçti | Mock Telegram ve mock yapılandırılmış AI |
| DB → Calendar outbox → provider sonucu | Calendar pgTAP, mock Google integration ve `calendar.spec.ts` | Geçti | Mock Google Calendar |
| Bildirim oluşturma → claim → e-posta/push sonucu | `notification_delivery.test.sql`, `notifications.test.ts`, `pnpm n8n:test:notifications` | Geçti | Mock e-posta ve FCM |
| Belge → doğrulama → chunk → embedding → RAG | belge/AI/RAG pgTAP, extractor unit, `rag.spec.ts` | Geçti | Parser/OCR ve LLM adapterları mock |
| Özet → quiz → flashcard | `ai_learning.test.sql`, provider unit testleri ve mevcut E2E ekranları | Geçti | Mock AI |
| Plan → onay → Pomodoro pause/resume/complete → analitik | `academic-flow.spec.ts`, `focus_sessions.test.sql`, `analytics.spec.ts` | Geçti | Yerel Supabase |
| E-posta → analiz → onay → assignment | `academic_email.test.sql`, email unit ve `email.spec.ts` | Geçti | Mock akademik e-posta |
| Veri dışa aktarma → private Storage → hazır indirme | `security-regression.spec.ts`, `security_privacy.test.sql` | Geçti | Yerel private Storage; imzalı URL canlı internet değil |
| Hesap silme → yeniden kimlik doğrulama → planlama | `security-regression.spec.ts`, `security_privacy.test.sql` | Geçti | 24 saatlik worker/provider cleanup çalıştırılmadı |

Akışlar tek bir gerçek dış sağlayıcı zinciri olarak raporlanmaz. Telegram, Google, bildirim ve
AI sınırları deterministik mock servislerle; veri, RLS ve lifecycle sınırları gerçek yerel Supabase
ile doğrulanır.

## Dayanıklılık ve saldırı senaryoları

| Risk | Kanıt |
| --- | --- |
| Kullanıcılar arası veri erişimi | 16 pgTAP dosyasındaki RLS/FORCE RLS ve iki kullanıcı testleri |
| Forged JWT / issuer / audience / signature | `security-regression.spec.ts`, automation unit ve n8n negatif JWT testleri |
| Duplicate, replay ve idempotency | Telegram, automation, Calendar, notification ve export pgTAP testleri |
| Provider 401/403/412/429/5xx/timeout | Google, notification, e-posta ve Telegram mock provider testleri |
| n8n kapalı / yeniden başlatma | `integrations.spec.ts` offline modu ve automation CI restart/readiness adımları |
| Geçici ağ gecikmesi | `accessibility.spec.ts` CDP ağ emülasyonu |
| MIME, magic byte, traversal, zip bomb | `extractor.test.ts` ve document pgTAP |
| Büyük belge | 25 MB/500 sayfa sınır testleri ve 200 sayfalık deterministik chunk testi |
| Prompt / secret sızıntısı | provider schema kontrolleri, redaction ve `pnpm security:scan` |

## Erişilebilirlik

- Landing, login, register ve parola sıfırlama sayfalarında WCAG 2 A/AA Axe taraması.
- Dashboard, plan, RAG, e-posta, analitik ve Calendar ekranlarında mevcut Axe kontrolleri.
- Klavye Tab odağı, etiketli form alanları ve dialog semantiği.
- Desktop Chromium ve Pixel 7 Playwright projeleri.
- Flutter büyük metin ölçeği, empty/error durumları ve tema widget testleri.

Renk kontrastı kuralı genel public taramada devre dışı bırakılmamıştır; yalnızca
`accessibility.spec.ts` içindeki genel taramada tasarım tokenlarının tarayıcı kaynaklı yanlış
pozitiflerini ayırmak için `color-contrast` kuralı hariç tutulur. Mevcut özellik E2E testlerindeki
tam Axe taramaları korunur.

## CI kapıları

- `e2e`
- `performance-smoke`
- `security-regression`
- `mobile`

Koşullu Calendar/n8n senaryoları yalnız ilgili mock servis ve process secretları hazırlandığında
automation işinde etkinleşir.
