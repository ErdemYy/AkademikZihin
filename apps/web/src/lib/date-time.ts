export const DEFAULT_TIME_ZONE = "Europe/Istanbul";

const partsInTimeZone = (date: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "2-digit",
    second: "2-digit",
    timeZone,
    year: "numeric",
  }).formatToParts(date);

  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
};

const timeZoneOffset = (date: Date, timeZone: string): number => {
  const parts = partsInTimeZone(date, timeZone);
  const localAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return localAsUtc - date.getTime();
};

export const localDateTimeToUtc = (value: string, timeZone = DEFAULT_TIME_ZONE): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Geçersiz yerel tarih-saat değeri.");

  const [, year, month, day, hour, minute] = match;
  const utcGuess = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
  const firstOffset = timeZoneOffset(new Date(utcGuess), timeZone);
  let instant = utcGuess - firstOffset;
  const secondOffset = timeZoneOffset(new Date(instant), timeZone);
  if (secondOffset !== firstOffset) instant = utcGuess - secondOffset;

  return new Date(instant).toISOString();
};

export const utcToLocalInput = (value: string | null, timeZone = DEFAULT_TIME_ZONE): string => {
  if (!value) return "";
  const parts = partsInTimeZone(new Date(value), timeZone);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
};

export const formatDateTime = (value: string | null, timeZone = DEFAULT_TIME_ZONE): string =>
  value
    ? new Intl.DateTimeFormat("tr-TR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone,
      }).format(new Date(value))
    : "Tarih belirtilmedi";

export const formatDate = (value: string, timeZone = DEFAULT_TIME_ZONE): string =>
  new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone }).format(
    new Date(`${value}T12:00:00Z`),
  );

export const formatTime = (value: string): string => value.slice(0, 5);

export const daysUntil = (value: string, now = new Date()): number =>
  Math.ceil((new Date(value).getTime() - now.getTime()) / 86_400_000);
