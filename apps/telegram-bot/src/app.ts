import { APP_NAME } from "@akademikzihin/config";
import type { HealthStatus } from "@akademikzihin/shared-types";
import { type BotRuntimeEnvironment, loadBotEnvironment } from "@akademikzihin/validation";

export interface BotRuntime {
  readonly environment: BotRuntimeEnvironment;
  readonly health: HealthStatus;
}

export interface StartBotOptions {
  readonly environment: Record<string, string | undefined>;
  readonly logger?: Pick<Console, "info">;
  readonly now?: () => Date;
}

export const startBot = ({
  environment,
  logger = console,
  now = () => new Date(),
}: StartBotOptions): BotRuntime => {
  const validatedEnvironment = loadBotEnvironment(environment);
  const health: HealthStatus = {
    checkedAt: now().toISOString(),
    service: "telegram-bot",
    status: "ok",
    version: "0.1.0",
  };

  logger.info(
    `${APP_NAME} Telegram bot iskeleti hazır (${validatedEnvironment.APP_ENV}). Telegram bağlantısı etkin değil.`,
  );

  return { environment: validatedEnvironment, health };
};
