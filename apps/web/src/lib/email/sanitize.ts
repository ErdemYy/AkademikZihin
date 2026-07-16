import { createHash } from "node:crypto";

const decodeEntities = (value: string): string =>
  value
    .replaceAll(/&nbsp;/giu, " ")
    .replaceAll(/&amp;/giu, "&")
    .replaceAll(/&lt;/giu, "<")
    .replaceAll(/&gt;/giu, ">")
    .replaceAll(/&quot;/giu, '"')
    .replaceAll(/&#39;|&apos;/giu, "'")
    .replaceAll(/&#(\d{1,7});/gu, (_, code: string) =>
      String.fromCodePoint(Math.min(Number(code), 0x10ffff)),
    );

export const sanitizeEmailHtml = (html: string): string => {
  const withoutActiveContent = html
    .replaceAll(/<!--[\s\S]*?-->/gu, " ")
    .replaceAll(
      /<(script|style|iframe|form|object|embed|svg|video|audio|img)\b[^>]*>[\s\S]*?<\/\1\s*>/giu,
      " ",
    )
    .replaceAll(/<(script|style|iframe|form|object|embed|svg|video|audio|img)\b[^>]*\/?>/giu, " ")
    .replaceAll(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\s*>/giu, "\n")
    .replaceAll(/<[^>]+>/gu, " ");
  return decodeEntities(withoutActiveContent)
    .replaceAll(/\bhttps?:\/\/\S+/giu, "[bağlantı kaldırıldı]")
    .replaceAll(/[ \t]+/gu, " ")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim()
    .slice(0, 20_000);
};

export const normalizeEmailText = (input: { html?: string; text?: string }) => {
  const normalized = input.text?.trim()
    ? input.text
        .replaceAll(/\bhttps?:\/\/\S+/giu, "[bağlantı kaldırıldı]")
        .replaceAll(/\s+/gu, " ")
        .trim()
        .slice(0, 20_000)
    : sanitizeEmailHtml(input.html ?? "");
  return {
    contentSha256: createHash("sha256").update(normalized, "utf8").digest("hex"),
    safeExcerpt: normalized.slice(0, 1_200),
    sanitizedText: normalized,
  };
};
