import "server-only";

import {
  type GoogleCalendarEnvironment,
  loadGoogleCalendarEnvironment,
} from "@akademikzihin/validation";

let cached: GoogleCalendarEnvironment | undefined;

export const getGoogleCalendarEnvironment = (): GoogleCalendarEnvironment => {
  cached ??= loadGoogleCalendarEnvironment(process.env);
  return cached;
};

export const resetGoogleCalendarEnvironmentForTests = (): void => {
  cached = undefined;
};
