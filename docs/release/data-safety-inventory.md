# Google Play Data Safety çalışma envanteri

Bu belge beyan hazırlığıdır; hukuki veya Play Console onayı değildir. Nihai cevaplar gerçek provider yapılandırması, beta ölçüm araçları ve hukuk uzmanı incelemesiyle doğrulanmalıdır.

| Veri kategorisi | Amaç | Saklama/işleme | Kullanıcı kontrolü |
| --- | --- | --- | --- |
| Hesap kimliği ve e-posta | Auth, hesap güvenliği | Supabase Auth | Hesap silme/veri dışa aktarma |
| Profil ve akademik tercihler | Kişiselleştirme | Supabase | Uygulamada düzenleme/silme |
| Ders, ödev, sınav, not, devam | Temel işlev | Supabase | CRUD, export, hesap silme |
| Takvim event/FreeBusy metadata | Takvim senkronizasyonu | Google Calendar + Supabase mapping | Bağlantı revoke ve takvim temizleme |
| Telegram chat/update metadata | Komut ve doğal dil girişi | Telegram + sınırlı Supabase kayıtları | Bot bağlantısını kaldırma |
| Push tokenı | Bildirim teslimi | Firebase + şifreli/erişim kontrollü kayıt | Logout/revoke |
| E-posta metadata/içerik özeti | Akademik duyuru çıkarımı | Gmail/IMAP + minimum gerekli kayıt | Bağlantı revoke, onay/silme |
| Yüklenen belge ve çıkarılan metin | Özet, quiz, RAG | Private Supabase Storage + DB | Belge silme/export |
| AI prompt/çıktı/embedding | Akıllı özellikler | Seçilen AI provider + sınırlı uygulama logu | Özelliği kullanmama, içerik silme |
| Kullanım, hata, performans | Güvenilirlik | Uygulama/monitoring; crash aracı seçilirse ayrıca | Retention ve opt-out politikası |

## Paylaşım/işleyiciler

Supabase, Telegram, Google, seçilen e-posta sağlayıcısı, Firebase ve seçilen AI/embedding sağlayıcısı yalnız ilgili özellik için veri işleyebilir. Reklam ağı veya veri brokerı mimaride yoktur. “Satılmıyor” beyanı nihai sözleşme ve SDK envanteri kontrol edilmeden garanti olarak yayımlanmaz.

## Güvenlik işaretleri

- TLS in transit
- Private Storage + RLS/FORCE RLS
- Provider tokenları ve hassas alanlarda şifreleme
- Server-side service role
- Hesap silme ve veri dışa aktarma workflow’u
- Log redaction ve secret scanning

## Play Console öncesi açık doğrulamalar

- Toplanan/paylaşılan her kategori için zorunlu/opsiyonel seçimi
- Ephemeral processing ve retention süresi
- Firebase/AI/email sağlayıcısının Data Safety tanımları
- Crash/analytics SDK’sı gerçekten eklenirse veri alanları
- Çocuklara yönelik hedef kitle kararı
- Gizlilik politikası ve hesap silme URL’lerinin yayında olması
