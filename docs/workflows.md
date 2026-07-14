# n8n Workflow'ları

## Amaç

Otomasyon kataloğunu, dosya standardını ve güvenilirlik kurallarını tanımlar. Çalıştırılabilir workflow JSON'ları ilgili uygulama fazlarında `n8n/workflows/` altına eklenecektir.

## Katalog

| Kimlik | Ad | Planlanan faz |
| --- | --- | --- |
| WF-01 | Doğal dilden görev ekleme | FAZ 5 |
| WF-02 | Günlük özet | FAZ 7 |
| WF-03 | Bildirim dağıtıcısı | FAZ 7 |
| WF-04 | Akıllı çalışma planı | FAZ 8 |
| WF-05 | Belge işleme | FAZ 12 |
| WF-06 | Haftalık rapor | FAZ 15 |
| WF-07 | Devamsızlık risk uyarısı | FAZ 11 |
| WF-08 | Quiz ve aralıklı tekrar | FAZ 13 |
| WF-09 | Akşam değerlendirmesi | FAZ 7 |
| WF-10 | Google Calendar senkronizasyonu | FAZ 6 |
| WF-11 | E-posta duyuru analizi | FAZ 16 |
| WF-12 | Hata işleme | FAZ 4 |

## Dosya ve belge standardı

- Dosyalar `WF-XX-kebab-case-name.json` biçiminde adlandırılır.
- Her workflow için amaç, tetikleyici, girdi, çıktı, hata durumları, environment değişkenleri ve çalıştırma yöntemi belgelenir.
- Workflow JSON'u credential, API anahtarı, gerçek webhook adresi veya kişisel veri içermez.
- Credential eşlemeleri örnek adlarla belgelenir ve gerçek değerler n8n credential store'da tutulur.

## Güvenlik ve güvenilirlik

- Webhook istekleri HMAC veya eşdeğer yöntemle doğrulanır.
- Request ID ve idempotency key taşınır; tekrar gelen istek çift kayıt üretmez.
- Dış girdiler ve AI çıktıları şemayla doğrulanır.
- Retry sayısı ve backoff sınırlıdır; kalıcı hatalar kullanıcıya veya geliştiriciye bildirilir.
- Loglarda hassas alanlar maskelenir.
- Kritik takvim ve içerik işlemleri kullanıcı onayı ister.

## Mevcut durum

FAZ 0'da workflow oluşturulmamıştır. n8n yerel servisi ve export prosedürü FAZ 1 ve FAZ 4'te uygulanacaktır.
