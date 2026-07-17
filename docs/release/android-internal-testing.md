# Android internal testing hazırlığı

## Mevcut durum

- Paket: `com.akademikzihin.mobile`
- Version name: `0.1.0`
- Version code: `1`
- Flutter: `3.41.1`
- Release APK: `apps/mobile/build/app/outputs/flutter-apk/app-release.apk`
- Gerçek cihaz: bağlı değil (`adb devices` listesi boş)
- Release keystore: yok
- AAB: üretilmedi
- Play Console yayını: yapılmadı

Mevcut Gradle ayarı release APK’yı debug signing ile imzalar. Bu APK yalnız kontrollü staging sideload/CI artifact kullanımı içindir; Play Store release’i olarak kullanılmamalıdır.

## Güvenli signing kurulumu

1. Keystore’u güvenli, yedekli ve erişimi sınırlandırılmış bir makinede oluşturun. Alias/parolaları issue, Git veya sohbet mesajına yazmayın.
2. Keystore’u repository dışında saklayın; kayıp durumunda Play App Signing kurtarma sürecini önceden belgeleyin.
3. `apps/mobile/android/key.properties.example` dosyasını Git dışındaki `key.properties` dosyasına kopyalayın.
4. `storeFile` için repository dışındaki mutlak veya güvenli göreli yolu kullanın.
5. Gradle release signing config’ini `key.properties` değerlerini okuyacak biçimde yalnız signing materyali sağlandıktan sonra etkinleştirin.
6. Secret scanner ve `git status --ignored` ile keystore/property dosyasının izlenmediğini doğrulayın.
7. AAB üretin:

```text
flutter build appbundle --release
```

8. `jarsigner -verify`/`apksigner verify` ve Play Console pre-launch report ile doğrulayın.

Bu görevde keystore oluşturulmadı ve AAB komutu çalıştırılmadı.

## Internal testing akışı

1. Ayrı staging Supabase/Firebase/Telegram/Google/provider değerleriyle bundle üretin.
2. Play Console > Testing > Internal testing > Create new release.
3. AAB’yi yükleyin; Play App Signing bildirimini inceleyin.
4. Release notes’a bunun staging ve production için uygun olmadığını yazın.
5. 3–5 güvenilir test kullanıcısını Google Group/e-posta listesine ekleyin.
6. Test login bilgilerini secret kanalından paylaşın; gerçek kişisel veri istemeyin.
7. Opt-in URL’sini yalnız test kullanıcılarıyla paylaşın.
8. 7–14 günlük test boyunca crash/ANR, notification, workflow ve geri bildirim metriklerini izleyin.

## Cihaz smoke senaryosu

Temiz cihaz/emülatör bağlandıktan sonra:

```text
adb devices
adb install -r apps/mobile/build/app/outputs/flutter-apk/app-release.apk
adb logcat -c
```

Kurmaca staging hesabıyla açılış, login, dashboard, ödev ekleme/tamamlama, push, deep link, Pomodoro background, belge yükleme, quiz, flashcard, offline cache ve logout test edilir. Sonunda:

```text
adb logcat -d
```

çıktısında fatal exception, ANR, token, e-posta, belge içeriği ve secret kontrol edilir. Sanitize edilmemiş log artifact’a eklenmez.
