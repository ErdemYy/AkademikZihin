# Akıllı Çalışma Planı (FAZ 8)

## Veri ve güven sınırı

`study_preferences`, `study_plan_generation_requests`, `study_plans` ve `study_tasks` kişisel tablolardır; RLS + FORCE RLS ve composite sahiplik FK'leri kullanır. Browser yalnız kendi tercihlerini ve görev durumunu güncelleyebilir. Üretim isteği idempotent RPC ile açılır; worker isteği atomik claim eder ve doğrulanmış taslağı tek `persist_study_plan_draft` transaction'ında kaydeder.

Plan ilk olarak `awaiting_approval` olur. `approve_own_study_plan` kullanıcı kimliğini `auth.uid()` üzerinden doğrular, planı active yapar ve ancak bu noktada her çalışma görevini FAZ 6 Calendar outbox'ına ekler. Reddedilen veya supersede edilmiş plan takvime yazılmaz.

## Deterministik algoritma

Öncelik puanı aciliyet %35, not etkisi %20, ders zorluğu %15, eksiklik %15, tahmini süre %10 ve ertelenme %5 ağırlıklarıyla hesaplanır. Büyük işler tercih edilen blok süresine bölünür. Aday bloklar geçmişe, ders saatine, geçerli FreeBusy bloğuna veya başka çalışma görevine çakışamaz; günlük maksimum süreyi ve tercih edilen gün/saat penceresini aşamaz. Minimum ara ve kısa mola, bir sonraki blok için meşgul aralık olarak uygulanır.

AI provider isteğe bağlıdır ve yalnız bir taslak önerebilir. Öneri kaynak sahipliği, tarih, busy blok, çakışma ve günlük limit doğrulamasından geçmezse veya timeout olursa deterministik fallback kullanılır. AI doğrudan Supabase'e veya Google Calendar'a erişmez.

## Web ve workflow

`/study-plan` haftalık blokları, günlük toplamı, oluştur/yeniden üret, onayla, reddet, tamamla, yeniden planlama isteği ve tek blok taşıma kontrollerini sunar. `/study-plan/preferences` kapasite, blok, mola, çalışma penceresi, gün ve otomatik yeniden planlama tercihleridir.

WF-04 her dakika pending/failed istekleri seçer, kısa ömürlü workflow JWT'siyle Next.js planning gateway'ini çağırır ve WF-12'ye bağlıdır. `pnpm n8n:test:planning` source/credential/endpoint bağını doğrular.
