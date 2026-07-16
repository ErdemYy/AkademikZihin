# FAZ 15 Tamamlama Raporu

## Yapılanlar

- Kullanıcının çalışma alışkanlıklarını, görev başarısını, quiz/flashcard performansını, notlarını, devam durumunu ve akademik hedeflerini birleştiren deterministik analitik altyapısı oluşturuldu.
- Bugün, bu hafta, son dört hafta ve bu dönem aralıkları; kullanıcı timezone'u ve `week_starts_on` tercihi dikkate alınarak hesaplandı.
- Haftalık rapor üretimi idempotent hale getirildi; AI kullanılamadığında deterministik anlatım üretildi ve AI anlatımının sayısal gerçekleri değiştirmesi engellendi.
- Web ve Flutter istemcilerine analitik özet, ders dağılımı, hedefler, rapor geçmişi ve rapor detayı eklendi.
- Haftalık rapor hazır, akademik gerileme, devamsızlık riski ve hedef başarısı bildirimleri mevcut e-posta/push altyapısına bağlandı.

## Oluşturulan veya Değiştirilen Dosyalar

- `supabase/migrations/20260716065329_add_weekly_reports_analytics.sql`
- `supabase/tests/weekly_analytics.test.sql`
- `supabase/tests/notification_delivery.test.sql`
- `packages/shared-types/src/database.types.ts`
- `apps/web/src/features/analytics/`
- `apps/web/src/app/(app)/analytics/`
- `apps/web/src/app/(app)/reports/weekly/`
- `apps/web/src/app/(app)/goals/`
- `apps/web/tests/e2e/analytics.spec.ts`
- `apps/web/src/components/app-navigation.tsx`
- `apps/web/src/app/globals.css`
- `apps/web/playwright.config.ts`
- `apps/mobile/lib/` ve `apps/mobile/test/` içindeki analitik/rapor/hedef istemci, ekran, cache ve test değişiklikleri
- `n8n/workflows/WF-15A-weekly-academic-report.json`
- `n8n/workflows/manifest.json`
- `infrastructure/scripts/n8n.mjs`

## Veritabanı Değişiklikleri

- `academic_goals`, `weekly_reports`, `weekly_report_metrics` ve `analytics_generation_jobs` tabloları oluşturuldu.
- Kullanıcı/hafta için duplicate raporu, kullanıcı/hedef dönemini ve job idempotency anahtarını koruyan unique kısıtlar eklendi.
- Rapor geçmişi, sorgulanabilir metrikler, ders bazlı metrikler ve job dispatch için indeksler eklendi.
- Dört kullanıcı tablosunda RLS ve FORCE RLS etkinleştirildi; browser rolleri yalnız kendi kayıtlarıyla sınırlandırıldı.
- `private.analytics_week_bounds`, `private.analytics_period_bounds`, `private.calculate_academic_metrics` ve `private.analytics_snapshot_core` ile deterministik hesaplama katmanı oluşturuldu.
- `public.analytics_snapshot`, `public.analytics_snapshot_for_user`, `public.generate_weekly_report`, `public.request_weekly_report`, `public.claim_analytics_job`, `public.complete_analytics_job` ve `public.fail_analytics_job` RPC'leri eklendi.
- Service-role rapor işlerinde açık ve doğrulanmış `user_id` zorunlu tutuldu.
- Hafta sınırları `pg_timezone_names`, profil timezone'u ve `week_starts_on` ile hesaplandı; dönem sınırı Ocak-Haziran / Temmuz-Aralık olarak tanımlandı.
- İptal edilen görev ve çalışma oturumları metriklerden çıkarıldı; yalnız tamamlanan quiz attempt'leri doğruluğa katıldı; sıfır veri bölme hatası üretmeden işlendi.
- Önceki eşit dönem karşılaştırması ve ders bazlı planlanan/gerçekleşen süreler sorgulanabilir metrik olarak saklandı.
- Extension veya vector boyutu değişikliği yapılmadı; FAZ 15 vektör araması gerektirmediği için FAZ 14'teki `vector(1024)` profili aynen korundu.

## n8n Workflow Değişiklikleri

- `WF-15A — Weekly Academic Report` eklendi: schedule, pending job seçimi, doğrulanmış kullanıcıyla claim, deterministik metrik sözleşmesi ve atomik complete akışı.
- Workflow, `WF-12` hata akışına bağlıdır; başarılı/hatalı execution verisini ve manuel execution verisini kalıcı saklamaz.
- Kaynak plandaki `WF-06` kodu depoda mevcut `WF-06 — Structured Academic Task Parser` ile çakıştığı için mevcut workflow bozulmadan yeni ve benzersiz `WF-15A` kodu kullanıldı.
- Yerel n8n import, activate, readiness, export ve drift kontrolleri 23 workflow ile tamamlandı.

## Web ve Mobil Ekranlar

- Web: `/analytics`, `/reports/weekly`, `/reports/weekly/[reportId]`, `/goals`.
- Analitik ekranında aralık seçimi, KPI kartları, planlanan/gerçekleşen süre, ders dağılımı, hedef ilerlemesi, riskler ve önceki dönem değişimleri gösterildi.
- Grafik verilerine erişilebilir tablo alternatifi eklendi; bilgi yalnız renkle aktarılmadı ve Pixel 7 görünümünde yatay taşma testi yapıldı.
- Haftalık rapor geçmişi, detay ekranı ve kullanıcı isteğiyle rapor üretme eylemi eklendi.
- Flutter'a haftalık özet, ders süreleri, görev/quiz performansı, hedefler, rapor geçmişi/detayı ve son başarılı veriyi kullanan mevcut offline read cache entegrasyonu eklendi.

## Çalıştırılan Testler

- Komut: `pnpm db:verify`
- Sonuç: 14 pgTAP dosyasında 474 test başarılı; migration reset, şema lint ve generated type kontrolü başarılı.
- Komut: `pnpm test`
- Sonuç: 118 Node/Vitest testi ve 18 Flutter testi başarılı.
- Komut: `pnpm --filter @akademikzihin/web test:e2e`
- Sonuç: 8 E2E testi başarılı, harici servis bayraklarına bağlı 6 test beklenen biçimde skip; masaüstü ve Pixel 7 analitik, Axe ve browser console kontrolleri başarılı.
- Komut: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`
- Sonuç: Başarılı; Next.js production build 39 rotayı tamamladı.
- Komut: `pnpm audit --audit-level high`
- Sonuç: Bilinen açık bulunmadı.
- Komut: `pnpm n8n:validate`
- Sonuç: 23 workflow ve 1 test fixture başarılı; yerel import/activate/readiness/export/check-drift de başarılı.
- Komut: `flutter pub get`, `flutter analyze`, `flutter test`, `flutter build apk --debug`
- Sonuç: Başarılı; debug APK üretildi.
- FAZ 15 pgTAP kapsamı: Europe/Istanbul hafta sınırı, farklı hafta başlangıcı, tüm zaman aralıkları, planlanan/gerçekleşen süre, iptal davranışları, quiz accuracy, flashcard retention, devamsızlık riski, önceki hafta karşılaştırması, sıfır veri, duplicate rapor, AI fallback/tutarlılık, hedef, bildirim idempotency, service-role kullanıcı filtresi, RLS ve sorgu smoke testi.

## Mock/Canlı AI Durumu

- Gerçek AI credential veya canlı model çağrısı eklenmedi.
- Haftalık sayısal metrikler bütünüyle PostgreSQL fonksiyonlarında deterministik hesaplanır.
- Opsiyonel AI narrative yalnız açıklayıcı metin olabilir; rakam içeren narrative reddedilir ve böylece sayısal gerçekler değiştirilemez.
- AI kullanılamazsa rapor deterministik Türkçe fallback anlatımıyla yine tamamlanır.

## Kabul Kriterleri

- [x] Haftalık metrikler doğru ve sorgulanabilir biçimde hesaplanıyor.
- [x] Timezone, UTC dönüşümü ve kullanıcı hafta başlangıcı doğru uygulanıyor.
- [x] Bugün, bu hafta, son dört hafta ve bu dönem aralıkları destekleniyor.
- [x] İptal/silinmiş kayıtlar ve tamamlanmamış quiz attempt'leri oranları bozmuyor.
- [x] Önceki eşit dönem karşılaştırması çalışıyor.
- [x] Haftalık rapor kullanıcı/hafta bazında idempotent.
- [x] AI olmadan deterministik rapor üretiliyor.
- [x] AI narrative sayısal gerçekleri değiştiremiyor.
- [x] Web ve Flutter analitik/rapor/hedef ekranları çalışıyor.
- [x] Grafiklerin erişilebilir tablo alternatifi, boş veri ve mobil görünüm davranışı var.
- [x] Haftalık rapor, risk ve hedef bildirimleri duplicate üretilmiyor.
- [x] RLS izolasyonu ve service-role kullanıcı filtresi test edildi.

## Bilinen Eksikler

- Gerçek AI narrative provider'ı ve credential'ı güvenlik kuralı gereği yapılandırılmadı; deterministik fallback aktiftir.
- Planın istediği `WF-06` kodu mevcut görev ayrıştırıcı workflow tarafından kullanıldığı için haftalık rapor benzersiz `WF-15A` koduyla eklendi.
- E2E entegrasyon paketindeki altı takvim/n8n senaryosu harici mock/online ortam bayrakları verilmediği için beklenen biçimde skip edildi.
- Flutter bağımlılık çözümleyicisi constraint dışındaki 16 yeni paket sürümünü bilgilendirme olarak raporladı; mevcut kilitli sürümlerde audit, analyze, test ve APK build başarılıdır.

## Güvenlik Notları

- Tüm yeni kullanıcı tablolarında RLS ve FORCE RLS vardır.
- Service-role job RPC'leri doğrulanmış kullanıcı filtresi olmadan çalışmaz.
- AI'ya ham kişisel kayıt listeleri gönderilmez; workflow deterministik, özetlenmiş metrik sözleşmesini kullanır.
- Ham prompt, ham model cevabı ve chain-of-thought için kalıcı kolon yoktur; n8n execution retention kapalıdır.
- Kaynak, browser static bundle ve unpack edilmiş APK taramalarında gerçek OpenAI, Google OAuth, Telegram veya Supabase credential bulunmadı.
- APK'deki Apache Tika MIME kataloğu yalnız PEM başlangıç/bitiş imza metinleri içerir; yapılandırılmış private-key gövdesi yoktur.

## Commit

- Önerilen mesaj: `feat(analytics): add weekly reports goals and academic insights`
- Kesin commit hash'i görev sonu ana raporunda verilecektir.

## Bir Sonraki Faz İçin Hazırlık

- FAZ 15 bu commit ve raporla kapatılmıştır.
- Kullanıcının açık onayı olmadan FAZ 16'ya geçilmeyecektir.
