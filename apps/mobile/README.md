# AkademikZihin Mobil

Flutter 3.41 ve Dart 3.11 tabanlı Android/iOS akademik asistan istemcisidir.

## Yapılandırma

Secret dosyası oluşturulmaz. Public Supabase URL/publishable anahtar ve API adresi build sırasında verilir:

```powershell
flutter run --dart-define=SUPABASE_URL=http://10.0.2.2:54321 `
  --dart-define=SUPABASE_ANON_KEY=<public-local-key> `
  --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

`ENABLE_FIREBASE=true` yalnız Firebase platform yapılandırması güvenli olarak sağlandığında kullanılmalıdır. Yapılandırma yoksa uygulama push katmanını devre dışı bırakır; testler mock token kaynağını kullanır. Service role, Firebase private key, n8n JWT ve webhook secret mobil binary'ye eklenmez.

Supabase oturumu `flutter_secure_storage` üzerinden Android Keystore/iOS Keychain arkasında saklanır. Android yedekleme kapalıdır.

## Komutlar

```powershell
flutter pub get
flutter analyze
flutter test
flutter build apk --debug
```

Public kimlikler: Android application ID ve iOS bundle ID `com.akademikzihin.mobile`.
