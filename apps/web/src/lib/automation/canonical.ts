import "server-only";

import { createHash } from "node:crypto";

const canonicalizeValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, nestedValue]) => nestedValue !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nestedValue]) => [key, canonicalizeValue(nestedValue)]),
    );
  }
  return value;
};

export const canonicalJson = (value: unknown): string => JSON.stringify(canonicalizeValue(value));

export const createPayloadSha256 = (input: {
  readonly operation: string;
  readonly payload: Record<string, unknown>;
  readonly schemaVersion: string;
  readonly userId: string;
}): string =>
  createHash("sha256")
    .update(
      canonicalJson({
        operation: input.operation.trim(),
        payload: input.payload,
        schemaVersion: input.schemaVersion,
        userId: input.userId,
      }),
      "utf8",
    )
    .digest("hex");
