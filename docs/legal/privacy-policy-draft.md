# Gizlilik Politikası — Hukuki Taslak

> Bu metin bir hukuki taslaktır; hukuk uzmanı tarafından incelenmemiştir ve KVKK/GDPR veya başka bir mevzuata uyumluluk garantisi vermez.

Yürürlük tarihi: `[TARİH]`  
Veri sorumlusu/işletmeci: `[GERÇEK UNVAN]`  
Adres: `[GERÇEK ADRES]`  
İletişim: `[GERÇEK GİZLİLİK E-POSTASI]`

## Kapsam ve veri kategorileri

AkademikZihin; hesap kimliği, profil tercihleri, ders/ödev/sınav/not/devam bilgileri, çalışma oturumları, bildirim tokenı, kullanıcı tarafından bağlanan Telegram/Google Calendar/akademik e-posta metadata’sı, yüklenen belgeler ve kullanıcı isterse AI prompt/çıktı/embedding verisini işleyebilir.

Parola ve provider tokenları istemci loguna yazılmaz. Service-role anahtarı yalnız sunucu tarafında tutulur. Belgeler private Storage ve erişim politikalarıyla korunur.

## Amaçlar ve hukuki dayanak placeholderları

- Hizmeti ve hesap güvenliğini sağlama: `[UYGUN HUKUKİ DAYANAK]`
- Kullanıcının talep ettiği entegrasyonları çalıştırma: `[UYGUN HUKUKİ DAYANAK]`
- Güvenilirlik, hata önleme ve kötüye kullanım güvenliği: `[UYGUN HUKUKİ DAYANAK]`
- Opsiyonel AI özellikleri: `[AÇIK RIZA/SÖZLEŞME DAYANAĞI İNCELEMESİ]`

Nihai dayanaklar ülke, kullanıcı grubu ve gerçek işletme modeline göre hukuk uzmanıyla belirlenmelidir.

## Sağlayıcılar ve aktarım

Özelliğe göre veriler Supabase (veritabanı/Auth/Storage), Telegram, Google (Calendar/Gmail OAuth), seçilen e-posta sağlayıcısı, Firebase Cloud Messaging ve seçilen AI/embedding sağlayıcısına iletilebilir. Bölge, alt işleyici, uluslararası aktarım ve saklama şartları gerçek sözleşmeler üzerinden ayrıca incelenir. Ayrıntı `third-party-processors.md` taslağındadır.

## Saklama

Veri yalnız amaç için gereken süre ve belgelenmiş retention kurallarıyla tutulur. Execution/log kayıtları sınırlı tutulur; test/beta verisi dönem sonunda temizlenir. Yasal zorunluluklar ve backup retention süreleri `[SÜRELER]` olarak kesinleştirilmelidir.

## Kullanıcı hakları

Kullanıcı hesabındaki veriyi görme/düzeltme, dışa aktarma, ilgili entegrasyonu revoke etme ve hesap silme talebi oluşturma imkânına sahiptir. Talep kanalı `[GERÇEK TALEP KANALI]`; kimlik doğrulama ve yanıt süreleri `[SÜREÇ/SÜRE]` olarak doldurulmalıdır.

## Güvenlik ve ihlal

RLS/FORCE RLS, private bucket, şifreli tokenlar, TLS, minimum yetki, secret rotation, log redaction, backup checksum ve izole restore kontrolleri kullanılır. Hiçbir teknik kontrol mutlak güvenlik garantisi değildir. İhlal iletişim süreci `[İHLAL PROSEDÜRÜ]` ile tamamlanmalıdır.

## Çocuklar ve değişiklikler

Hedef yaş grubu `[YAŞ/HEDEF KİTLE KARARI]` olarak belirlenmeden çocuklara yönelik beyan yapılmaz. Politika değişiklikleri sürümlenir ve önemli değişiklikler uygun kanaldan bildirilir.
