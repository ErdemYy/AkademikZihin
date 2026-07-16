# Güvenlik Regresyon Raporu

Son doğrulama: 16 Temmuz 2026

## Geçen kontroller

- 17 migration temiz yerel veritabanına uygulandı.
- 16 pgTAP dosyasında 563 kontrol geçti.
- Database lint hata üretmedi.
- Public tabloların RLS/FORCE RLS, view ve RPC grant denetimleri geçti.
- Kullanıcılar arası export, deletion, security event, akademik kayıt ve Storage erişimi reddedildi.
- Forged JWT, yanlış signature/issuer/audience/subject/jti/algorithm ve replay reddedildi.
- MIME/uzantı, magic byte, traversal, 25 MB, 500 sayfa ve Office zip-bomb sınırları geçti.
- Secret/token/ham e-posta alanı taraması temiz.
- Browser bundle ve mevcut APK secret taraması temiz.
- n8n 26 workflow + 1 kontrollü hata fixture doğrulaması geçti.

## Düzeltilen regresyon

Yeni service-role anahtar/claim biçiminde PostgREST, rolü birleşik `request.jwt.claims` JSON alanında
sunabiliyor. Önceki güvenlik migrationı yalnız eski `request.jwt.claim.role` alanını kontrol ettiği
için server-side export worker `SERVICE_ROLE_REQUIRED` hatası veriyordu.

`20260716143000_fix_service_role_claim_compatibility.sql`:

- Önceki migrationları değiştirmeden ileri migration olarak eklendi.
- Birleşik ve eski claim biçimini birlikte okuyan private yardımcı oluşturdu.
- Security event, rate limit, export claim/complete, deletion claim ve retention cleanup RPC'lerini
  aynı yetki sınırıyla güncelledi.
- Public/anon/authenticated kullanıcılara yardımcı fonksiyon execute izni vermedi.

## Canlı ve mock ayrımı

- Yerel Supabase gerçek Auth, PostgREST, PostgreSQL ve Storage ile kullanıldı.
- Telegram, Google Calendar, e-posta, FCM ve AI sağlayıcıları mock.
- Uzak Supabase'e migration push edilmedi.
- Gerçek OAuth/token/revoke veya gerçek hesap silme worker'ı çalıştırılmadı.

## Açık riskler

- 24 saatlik hesap silme worker'ı ve uzak sağlayıcı revoke işlemleri staging/production
  credentiallarıyla doğrulanmalı.
- Gerçek parser/OCR süreçleri için antivirüs, subprocess timeout ve kaynak kotası deployment
  katmanında test edilmeli.
- Production WAF/rate-limit davranışı FAZ 19 altyapısı kurulmadan ölçülemez.
