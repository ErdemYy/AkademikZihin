const ALLOWED_PATHS = [
  "/dashboard",
  "/courses",
  "/schedule",
  "/assignments",
  "/exams",
  "/study-plan",
  "/settings",
  "/auth/reset-password",
] as const;

export const safeInternalPath = (value: string | null, fallback = "/dashboard"): string => {
  if (!value?.startsWith("/") || value.startsWith("//")) return fallback;
  return ALLOWED_PATHS.some((path) => value === path || value.startsWith(`${path}/`))
    ? value
    : fallback;
};
