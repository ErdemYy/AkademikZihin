# Mülakat konuşma notları

## 30 saniyelik özet

“AkademikZihin, öğrencinin ders, ödev, sınav ve materyallerini birleştiren
Next.js + Flutter ürünüdür. Supabase RLS ile multi-tenant güvenliği, n8n ile
idempotent entegrasyonları, şema doğrulamalı AI ve kullanıcı onayıyla güvenli
otomasyonu çözdüm. Proje 17 migration, 79 tablo, 26 workflow ve kapsamlı
pgTAP/Playwright/Flutter testleri içeriyor.”

## Derinleşme başlıkları

- RLS neden tek başına yetmedi; composite owner foreign key tasarımı
- AI çıktısını neden doğrudan yazdırmadım; draft/confirmation state machine
- Calendar sync'te hash tabanlı conflict algılama
- Workflow retry ve idempotency
- RAG citation ve permission-aware retrieval
- Token kasası, key version ve rotasyon
- Gerçek production credential olmadan altyapı provası
- Mobilde güvenli oturum ve çevrimdışı okuma sınırı

## Dürüst sınırlar

- Canlı production deployment yapılmadı.
- Gerçek kullanıcı başarı metriği yok.
- Dış sağlayıcı E2E testlerinin bir bölümü credential-koşullu.
- İlk APK 52,71 MiB; boyut optimizasyonu backlog'da.
- Tek VPS topolojisi erken aşama içindir; yüksek ölçekte ayrıştırma gerekir.

## Sorulabilecek sorular

**Neden n8n?** Entegrasyon retry/gözlemlenebilirlik ve görsel operasyon için;
kritik yetki/güvenlik kontrolleri yine kod ve veritabanında.

**Neden Supabase?** PostgreSQL/RLS/Auth/Storage birlikte; taşıma maliyetini
azaltırken SQL güvenlik modelini koruyor.

**En zor bug?** Docker Desktop özel ağ adresinin n8n editor erişim provasını
yanlış pozitif göstermesi; test CIDR'ını production varsayılanından ayırarak
gerçek 403 sınırı oluşturdum.

**Bir sonraki teknik yatırım?** Staging deployment, gerçek provider contract
testleri, SLO/trace, AAB boyut optimizasyonu ve pilot kullanıcı telemetry'si.
