import type { AppEnvironment } from "@akademikzihin/shared-types";

export const APP_NAME = "AkademikZihin" as const;
export const DEFAULT_LOCALE = "tr-TR" as const;
export const DEFAULT_TIMEZONE = "Europe/Istanbul" as const;
export const APP_ENVIRONMENTS = [
  "development",
  "production",
  "test",
] as const satisfies readonly AppEnvironment[];

export const isAppEnvironment = (value: string): value is AppEnvironment =>
  APP_ENVIRONMENTS.some((environment) => environment === value);
