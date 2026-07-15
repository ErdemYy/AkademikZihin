import "server-only";

export const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

export const formatNotificationDate = (value: Date, timezone: string): string =>
  new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: timezone,
  }).format(value);

export const renderNotificationEmail = (input: {
  body: string;
  title: string;
  timezone: string;
  scheduledAt?: Date;
}): { html: string; subject: string; text: string } => {
  const title = escapeHtml(input.title);
  const body = escapeHtml(input.body).replaceAll("\n", "<br>");
  const date = escapeHtml(formatNotificationDate(input.scheduledAt ?? new Date(), input.timezone));
  return {
    subject: input.title.slice(0, 300),
    text: `${input.title}\n\n${input.body}\n\n${date}`,
    html: `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f4f6fb;font-family:Arial,sans-serif;color:#172033"><main style="max-width:620px;margin:auto;padding:24px"><section style="background:#fff;border-radius:16px;padding:28px"><p style="color:#53627a;margin-top:0">AkademikZihin</p><h1 style="font-size:24px">${title}</h1><p style="font-size:16px;line-height:1.6">${body}</p><p style="color:#6b7280;font-size:13px">${date}</p></section></main></body></html>`,
  };
};

const minutes = (value: string): number => {
  const [hour = "0", minute = "0"] = value.split(":");
  return Number(hour) * 60 + Number(minute);
};

export const isInQuietHours = (
  now: Date,
  timezone: string,
  start: string,
  end: string,
): boolean => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    timeZone: timezone,
  }).formatToParts(now);
  const local =
    Number(parts.find((part) => part.type === "hour")?.value ?? 0) * 60 +
    Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const from = minutes(start);
  const until = minutes(end);
  if (from === until) return false;
  return from < until ? local >= from && local < until : local >= from || local < until;
};
