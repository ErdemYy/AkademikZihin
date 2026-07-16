# Ölçülmüş sonuçlar

Ölçümler 16 Temmuz 2026 tarihinde yerel Windows/Docker Desktop ortamında
alınmıştır. Canlı kullanıcı veya production SLA ölçümü değildir.

| Alan | Sonuç |
|---|---:|
| Migration | 17 |
| Uygulama tablosu (`public` + `private`) | 79 |
| n8n workflow | 26 |
| Web sayfası | 44 |
| Web route handler | 21 |
| Mobil kullanıcı ekranı | 18 |
| pgTAP assertion | 563 başarılı |
| Web Vitest | 107 başarılı |
| Telegram bot Vitest | 13 başarılı |
| Validation Vitest | 11 başarılı |
| API client Vitest | 2 başarılı |
| Yerel Supabase entegrasyon | 23 başarılı |
| Flutter test | 20 başarılı |
| E2E ana koşu | 16 başarılı, 6 credential-koşullu skip |
| Portfolio browser capture | 1 başarılı, 12 ekran |
| Performance Playwright | 2 başarılı |
| k6 | 174 istek, %0 hata, p95 47,19 ms, max 145,79 ms |
| Dashboard production smoke | 370 ms |
| Release APK | 55.267.846 byte / 52,71 MiB |
| APK SHA-256 | `cec1d7a19743dc83a19c036b050b3607215eb089cca35d14cda6f544f842f999` |

## Yorum

- Temel yerel endpoint yükü test eşiğinin altında kaldı.
- E2E skip'leri başarısızlık değildir; gerçek Telegram/Google/provider
  credential'ı gerektiren koşullu senaryolardır.
- APK boyutu ilk release için yüksektir; sonraki adım ABI split/App Bundle ve
  asset/dependency analizi olmalıdır.
- Canlı kapasite, uptime ve gerçek öğrenci etkisi ölçülmemiştir.
