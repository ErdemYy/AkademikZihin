import "server-only";

import { notificationEnvironmentSchema } from "@akademikzihin/validation";
import type { z } from "zod";

let cached: z.infer<typeof notificationEnvironmentSchema> | undefined;

export const getNotificationEnvironment = () =>
  (cached ??= notificationEnvironmentSchema.parse(process.env));

export const resetNotificationEnvironmentForTests = (): void => {
  cached = undefined;
};
