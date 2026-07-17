# Play Store listing taslağı

Yayın yapılmamıştır. Metinler internal testing incelemesi ve ürün sahibinin onayı için taslaktır.

## Kimlik

- Uygulama adı: AkademikZihin
- Paket adı: `com.akademikzihin.mobile`
- Version name/code: `0.1.0` / `1`
- Kategori önerisi: Eğitim

## Kısa açıklama

Derslerini, ödevlerini ve çalışma planını tek yerde yöneten akademik asistan.

## Uzun açıklama

AkademikZihin; ders, ödev, sınav ve çalışma oturumlarını planlamaya yardımcı olan kişisel bir akademik çalışma alanıdır. Telegram üzerinden doğal dil girdileri, ayrı bir akademik Google Calendar, hatırlatmalar, Pomodoro, belge özetleri, quiz, flashcard ve kaynaklı soru-cevap özelliklerini bir araya getirir.

Yapay zekâ çıktıları kullanıcı onayı ve kaynak kontrolünün yerini almaz. Özellik kullanılabilirliği staging yapılandırmasına ve bağlı sağlayıcılara göre değişebilir.

## Görsel kontrol listesi

- Telefon: dashboard, ders/ödev, çalışma planı, Pomodoro, belge, quiz, flashcard, RAG, analitik
- Tablet: en az bir 7–10 inç yerleşim kontrolü
- Her görselde yalnız kurmaca veri
- Bildirim, e-posta, token, gerçek kişi adı veya belge içeriği görünmemeli
- Koyu/açık tema ve Türkçe metin taşması kontrol edilmeli

## İkon ve grafikler

- Adaptive icon foreground/background
- 512×512 yüksek çözünürlüklü ikon
- 1024×500 feature graphic
- Şeffaflık, küçük boyutta okunabilirlik ve marka hakkı kontrolü

Mevcut launcher ikonları teknik olarak vardır; ürün/marka onayı yapılmamıştır.

## Zorunlu URL placeholderları

- Gizlilik politikası: `[GİZLİLİK_POLİTİKASI_HTTPS_URL]`
- Hesap silme: `[HESAP_SİLME_HTTPS_URL]`
- Destek e-postası: `[GERÇEK_DESTEK_EPOSTASI]`

Placeholderlar gerçek, yayınlanmış HTTPS hedeflerle değiştirilmeden Play Store gönderimi yapılmaz.

## Test kullanıcı talimatı

- Ortam: yalnız staging
- Kullanıcı: `[KURMACA_TEST_KULLANICI_ADI]`
- Parola dağıtımı: `[GÜVENLİ_SECRET_KANALI]`
- Google/Telegram bağlantısı: yalnız ayrı staging hesapları
- Test sonunda kurmaca veri ve provider eventleri temizlenir.
