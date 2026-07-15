# AkademikZihin Telegram Bot

TypeScript tabanlı Telegram istemcisi, güvenli kurulum komutları ve Faz 5 mock/fixture test aracıdır. Runtime mesaj işleme n8n WF-05–WF-08 içinde kalır; bu uygulama normal çalışma sırasında Supabase'e veri yazmaz.

## Development bot kurulumu

BotFather ile üretim botundan ayrı bir development bot oluşturun. Tokenı yalnız secret manager veya process environment içinde tutun; `.env`, workflow JSON, komut çıktısı ya da ekran görüntüsüne koymayın. Bot username değerini `TELEGRAM_BOT_USERNAME` olarak tanımlayın. Telegram bir bot için aynı anda tek webhook tuttuğundan development ve production botlarını ayırın.

Public webhook HTTPS olmalı ve n8n production yolu `/webhook/akademikzihin/v1/telegram/update` ile bitmelidir. `TELEGRAM_WEBHOOK_SECRET` 16–256 karakterlik `A-Z a-z 0-9 _ -` değeridir.

```powershell
pnpm --filter @akademikzihin/telegram-bot telegram:validate-env
pnpm --filter @akademikzihin/telegram-bot telegram:get-me
pnpm --filter @akademikzihin/telegram-bot telegram:set-commands
pnpm --filter @akademikzihin/telegram-bot telegram:set-webhook
pnpm --filter @akademikzihin/telegram-bot telegram:get-webhook-info
pnpm --filter @akademikzihin/telegram-bot telegram:delete-webhook
```

`set-webhook`, yalnız `message` ve `callback_query` update türlerini kaydeder ve secret token gönderir. Kullanıcı botu engellerse outbound çağrı 403 döner; hata güvenli sınıflandırılır. Bot tokenı hiçbir hata mesajına yazılmaz.

## Bağlantı ve görev akışı

Web tek kullanımlık 192-bit kod üretir; DB yalnız SHA-256 hash saklar. Kullanıcı deep linki özel sohbette açar, bot pending bağlantı oluşturur ve web kullanıcısı görünen Telegram hesabını ayrıca onaylar. Grup sohbetleri reddedilir. Doğal dil mesajı yalnız yapılandırılmış taslak üretir; assignment veya exam ancak ön izlemedeki callback onayından sonra atomik RPC ile yazılır.

## Anahtarsız yerel test

`test/fixtures` içinde 11 kurmaca Telegram update'i bulunur. `mock:start`, Telegram Bot API çağrılarını ve OpenAI-compatible `/v1/responses` endpoint'ini taklit eder; tokenı kayıtlarda maskeler ve 403/429/timeout senaryolarını destekler.

```powershell
pnpm --filter @akademikzihin/telegram-bot test
pnpm --filter @akademikzihin/telegram-bot mock:start
```

Canlı smoke test yalnız ayrı development botu, geçerli OpenAI anahtarı ve public HTTPS mevcutsa yapılır. Test sonunda webhook durumu raporlanır; production botuna dokunulmaz.
