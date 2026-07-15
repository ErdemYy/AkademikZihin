import "server-only";

import {
  type AutomationServerEnvironment,
  loadAutomationServerEnvironment,
} from "@akademikzihin/validation";

let cachedEnvironment: AutomationServerEnvironment | undefined;

export const getAutomationEnvironment = (): AutomationServerEnvironment => {
  cachedEnvironment ??= loadAutomationServerEnvironment(process.env);
  return cachedEnvironment;
};

export const resetAutomationEnvironmentForTests = (): void => {
  cachedEnvironment = undefined;
};
