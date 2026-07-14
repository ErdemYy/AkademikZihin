export const optionalText = (value: FormDataEntryValue | null): string | null => {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
};

export const requiredText = (value: FormDataEntryValue | null): string =>
  typeof value === "string" ? value.trim() : "";

export const optionalNumber = (value: FormDataEntryValue | null): number | null => {
  const normalized = optionalText(value);
  if (normalized === null) return null;
  return Number(normalized);
};

export const requiredNumber = (value: FormDataEntryValue | null): number =>
  Number(requiredText(value));

export const checkboxValue = (value: FormDataEntryValue | null): boolean => value === "on";
