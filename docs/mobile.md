# Mobil uygulama

## Kapsam

Mobil istemci kayıt/giriş/çıkış, token yenileme ve şifre sıfırlama; dashboard, program, ders, ödev, sınav, çalışma planı, bildirim ve ayarlar ekranlarını sunar. Ödev ekleme/düzenleme/tamamlama, sınav ekleme/düzenleme, plan onayı ve bildirim tercihleri RLS korumalı Supabase çağrılarıdır.

## Güvenlik sınırı

- Oturum JSON'u Android Keystore/iOS Keychain destekli güvenli depoda tutulur.
- Yalnız public Supabase anahtarı build config olabilir; service role ve sağlayıcı secretları yasaktır.
- FCM tokenı bearer oturumuyla web sunucusuna gönderilir. Sunucu kullanıcıyı doğrular ve tokenı FAZ 7 AES-GCM kasasına yazar.
- Mobil istemci n8n'e doğrudan bağlanmaz.
- Production debug log varsayılan olarak kapalıdır.

## Çevrimdışı davranış

Program, ödev, sınav ve planı içeren son başarılı snapshot cihazda tutulur. Bağlantı yoksa snapshot gösterilir ve eski veri açıkça işaretlenir. Mutation kuyruğu yoktur; çevrimdışı ekleme, düzenleme, tamamlama veya onay işlemi başarı gibi gösterilmez.

## Push ve deep link

Firebase platform dosyaları sağlanırsa FCM token alma/yenileme çalışır. Credential olmayan geliştirme ve CI ortamı mock kaynak kullanır. `assignment`, `exam` ve `study_task` deep link türleri ilgili ekrana ve kayda yönlenir.

## Platform notları

Windows üzerinde Android debug APK doğrulanır. iOS derlemesi Xcode/macOS gerektirdiğinden Windows'ta çalıştırılamaz.
