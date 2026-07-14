# AkademikZihin Telegram Bot

FAZ 1 için TypeScript tabanlı, Telegram ağına bağlanmayan başlangıç uygulamasıdır.

## Davranış

Uygulama ortam değişkenlerini doğrular, güvenli bir başlangıç mesajı yazar ve test edilebilir sağlık durumu üretir. `TELEGRAM_BOT_TOKEN` bu fazda okunmaz veya istenmez. Gerçek Telegram entegrasyonu FAZ 5 kapsamındadır.

## Komutlar

```powershell
pnpm dev:bot
pnpm --filter @akademikzihin/telegram-bot test
pnpm --filter @akademikzihin/telegram-bot build
```

Hata durumları yalnızca eksik alan adlarını bildirir; ortam değerlerini loglamaz.
