import { loadTelegramBotEnvironment } from "@akademikzihin/validation";

import { TELEGRAM_COMMANDS, TelegramClient } from "./telegram-client.js";

const environment = loadTelegramBotEnvironment(process.env);
const client = new TelegramClient({ token: environment.TELEGRAM_BOT_TOKEN });
const command = process.argv[2];

const run = async (): Promise<void> => {
  switch (command) {
    case "get-me":
      console.info(JSON.stringify(await client.call("getMe")));
      return;
    case "set-commands":
      await client.call("setMyCommands", { commands: TELEGRAM_COMMANDS });
      console.info("Telegram komutları güncellendi.");
      return;
    case "set-webhook":
      await client.call("setWebhook", {
        allowed_updates: ["message", "callback_query"],
        drop_pending_updates: false,
        secret_token: environment.TELEGRAM_WEBHOOK_SECRET,
        url: environment.TELEGRAM_WEBHOOK_PUBLIC_URL,
      });
      console.info("Telegram webhook güvenli biçimde güncellendi.");
      return;
    case "get-webhook-info":
      console.info(JSON.stringify(await client.call("getWebhookInfo")));
      return;
    case "delete-webhook":
      await client.call("deleteWebhook", { drop_pending_updates: false });
      console.info("Telegram webhook kaldırıldı.");
      return;
    case "validate-env":
      console.info("Telegram bot ortam değişkenleri geçerli.");
      return;
    default:
      throw new Error(
        "Komut: validate-env|get-me|set-commands|set-webhook|get-webhook-info|delete-webhook",
      );
  }
};

await run();
