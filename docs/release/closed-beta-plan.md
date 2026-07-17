# AkademikZihin kapalı beta planı

## Kapsam

- Kullanıcı: 3–5 güvenilir test kullanıcısı
- Süre: 7–14 gün
- Ortam: yalnız staging
- Veri: kurmaca veya test kullanıcısının açıkça beta için oluşturduğu düşük hassasiyetli veri
- Production deployment ve Play Store production track: kapsam dışı

## Giriş ve çıkış ölçütleri

Giriş için staging HTTPS, ayrı provider hesapları, backup/restore provası, monitoring alarm testi, gerçek cihaz smoke, hukuk placeholderlarının çözülmesi ve P0 güvenlik maddelerinin kapanması gerekir.

Çıkış için veri kaybı/gizlilik ihlali olmamalı; crash/ANR ve login/workflow başarısızlıkları kabul edilen eşiklerde kalmalı; hesap silme/export senaryosu çalışmalı; açık P0 bulunmamalıdır.

## Toplanacak metrikler

| Metrik | Kaynak | İlk inceleme eşiği |
| --- | --- | --- |
| Login başarısızlık oranı | Auth logları | `%5` üzeri incele |
| Crash/ANR | Android vitals/logcat | Her crash P0/P1 triage |
| Workflow hata oranı | n8n workflow logları | `%2` üzeri incele |
| Notification delivery oranı | Delivery logları | `%95` altı incele |
| Calendar conflict oranı | Sync conflict kayıtları | Trend ve yanlış overwrite sıfır |
| AI validation hataları | Structured output validation | `%5` üzeri incele |
| Ortalama/P95 response | Web/n8n monitoring | P95 bütçeyi aşarsa incele |
| Günlük AI maliyeti | Provider usage | Tanımlı günlük limit aşılmaz |
| Backup başarısı | Backup metriği/checksum | Günlük `%100` |
| Aktif kullanıcı | Auth/uygulama metriği | Yalnız beta kohortu |
| Kullanıcı geri bildirimi | Feedback formu | Günlük triage |

## Operasyon ritmi

- Gün 0: onboarding, izinler, staging uyarısı, test veri rehberi
- Her gün: health, error, maliyet, backup age ve P0 kontrolü
- 3./7. gün: geri bildirim görüşmesi ve bug triage
- Son gün: export/silme, provider revoke, test veri temizliği ve karar raporu

## P0 durdurma koşulları

- Kullanıcılar arası veri sızıntısı veya RLS bypass
- Secret/token loglanması
- Geri döndürülemeyen veri kaybı
- Yanlış production provider/domain kullanımı
- Kontrolsüz AI maliyeti
- Hesap silme/revoke işleminin çalışmaması

Bu koşullarda beta erişimi kapatılır, secretlar rotate edilir ve veri etkisi incelenmeden devam edilmez.
