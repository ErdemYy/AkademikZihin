# Hesap Silme ve Veri Dışa Aktarma Politikası — Hukuki Taslak

> Süreç taslağıdır; hukuk uzmanı tarafından incelenmemiştir.

Talep URL’si: `[HESAP_SİLME_HTTPS_URL]`  
İletişim: `[GERÇEK GİZLİLİK E-POSTASI]`

## Kullanıcı akışı

1. Oturum açmış kullanıcı hesap ayarlarından dışa aktarma veya silme talebi oluşturur.
2. Hassas işlem için yakın tarihli oturum/yeniden doğrulama istenir.
3. Kullanıcı kapsamı ve geri alınamaz etkileri görür, talebi ayrıca onaylar.
4. Sistem yeni provider işlerini durdurur; Telegram, Google Calendar, akademik e-posta ve push bağlantılarını revoke eder.
5. Export istenmişse kullanıcıya ait desteklenen veri makinece okunabilir paket olarak hazırlanır; kısa süreli ve erişim kontrollü link kullanılır.
6. Silme işi kullanıcıya ait uygulama kayıtlarını, private Storage objectlerini ve bağlantı secretlarını temizler; Auth hesabı oturumlar revoke edildikten sonra silinir.
7. İşlem sonucu kişisel veri içermeyen audit kaydıyla takip edilir.

## Backup ve istisnalar

Aktif sistemden silinen veri, değiştirilemez backup retention süresi boyunca sınırlı erişimli yedekte kalabilir ve yalnız felaket kurtarmada geri dönebilir; geri yükleme halinde deletion tombstone/yeniden silme prosedürü uygulanır. Süre `[BACKUP RETENTION]` olarak kesinleştirilmelidir.

Hukuki saklama zorunluluğu varsa kapsam, süre ve erişim gerekçesi `[YASAL İSTİSNA]` olarak belgelenir; genel amaçla kullanılmaz.

## Süre ve doğrulama

Talep onayı, hedef tamamlanma süresi ve kullanıcı bildirimi `[SLA]` olarak hukuk/operasyon onayıyla doldurulmalıdır. Silme testleri yalnız kurmaca staging kullanıcısıyla yapılır.
