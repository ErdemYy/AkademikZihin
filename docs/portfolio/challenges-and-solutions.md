# Karşılaşılan problemler ve çözümler

## Kullanıcılar arası veri ilişkilendirme

Yalnız RLS, yanlış foreign key ile başka kullanıcıya ait dersin bağlanmasını
tek başına engellemez. Çözüm: ilişkilerde `(entity_id, user_id)` composite
foreign key ve pgTAP saldırı testleri.

## n8n tekrarları ve çift kayıt

Webhook retry'ları aynı işi birden fazla kez çalıştırabilir. Çözüm:
idempotency key, correlation ID, nonce, request kayıtları ve deterministik
workflow status geçişleri.

## AI çıktısının güvenilmezliği

Model metni doğrudan veritabanı sözleşmesi değildir. Çözüm: sınırlı prompt,
JSON/Zod şeması, kaynak metin hash'i, mock/fallback provider ve kullanıcı onayı.

## Çift yönlü takvim çakışması

Yerel ve uzak kayıt aynı anda değişebilir. Çözüm: base/local/remote hash,
sync origin, conflict tablosu ve açık “yereli/uzak olanı seç/ignore” akışı.

## RAG'de kaynak ve izin

Benzerlik araması yanlış kullanıcının chunk'ını döndürmemelidir. Çözüm:
retrieval öncesi kullanıcı/document sahipliği, embedding profile uyumu ve
cevapla birlikte kalıcı citation.

## Production provasını secretsız yapmak

Gerçek credential olmadan Compose/HTTPS/yedek/alarm zinciri doğrulanmalıydı.
Çözüm: geçici rastgele değerli rehearsal betikleri, `.localhost` Caddy TLS,
izole Docker volume restore ve mock Alertmanager alarmı.

## Windows/Docker ağ davranışı

Docker Desktop, yerel Caddy isteğini özel ağ IP'siyle gösterdiği için n8n panel
sınırı ilk provada yanlışlıkla izinli göründü. Çözüm: üretimde özel ağ
varsayılanını koruyan, provada eşleşmeyen test CIDR'ı kullanan yapılandırılabilir
access matcher.
