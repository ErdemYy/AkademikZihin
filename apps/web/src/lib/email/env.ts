import "server-only";

import {
  type AcademicEmailEnvironment,
  loadAcademicEmailEnvironment,
} from "@akademikzihin/validation";

let cached: AcademicEmailEnvironment | undefined;

export const getAcademicEmailEnvironment = (): AcademicEmailEnvironment => {
  cached ??= loadAcademicEmailEnvironment(process.env);
  return cached;
};

export const resetAcademicEmailEnvironmentForTests = (): void => {
  cached = undefined;
};
