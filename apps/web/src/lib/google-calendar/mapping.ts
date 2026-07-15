import { createHash } from "node:crypto";

import { localDateTimeToUtc } from "@/lib/date-time";

export type CalendarEntityType = "assignment" | "course_schedule" | "exam" | "study_task";

export interface GoogleEventBody {
  readonly description: string;
  readonly end: { readonly dateTime: string; readonly timeZone: string };
  readonly extendedProperties: {
    readonly private: Readonly<Record<string, string>>;
  };
  readonly id: string;
  readonly location?: string;
  readonly recurrence?: readonly string[];
  readonly start: { readonly dateTime: string; readonly timeZone: string };
  readonly summary: string;
  readonly transparency: "opaque" | "transparent";
  readonly visibility: "default";
}

interface BaseEntity {
  readonly id: string;
  readonly title: string;
  readonly userId: string;
}

export interface AssignmentCalendarEntity extends BaseEntity {
  readonly courseName: string | null;
  readonly dueAt: string;
  readonly priority: string;
  readonly status: string;
  readonly type: "assignment";
}

export interface ExamCalendarEntity extends BaseEntity {
  readonly courseName: string;
  readonly examAt: string;
  readonly examType: string;
  readonly location: string | null;
  readonly targetGrade: number | null;
  readonly type: "exam";
}

export interface CourseScheduleCalendarEntity extends BaseEntity {
  readonly courseName: string;
  readonly dayOfWeek: number;
  readonly endDate: string | null;
  readonly endTime: string;
  readonly location: string | null;
  readonly startDate: string;
  readonly startTime: string;
  readonly type: "course_schedule";
}

export interface StudyTaskCalendarEntity extends BaseEntity {
  readonly courseName: string | null;
  readonly scheduledEnd: string;
  readonly scheduledStart: string;
  readonly status: string;
  readonly type: "study_task";
}

export type CalendarEntity =
  | AssignmentCalendarEntity
  | CourseScheduleCalendarEntity
  | ExamCalendarEntity
  | StudyTaskCalendarEntity;

const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export const deterministicGoogleEventId = (
  userId: string,
  entityType: CalendarEntityType,
  entityId: string,
): string => sha256(`akademikzihin:v1:${userId}:${entityType}:${entityId}`).slice(0, 52);

export const calendarUserHash = (userId: string): string => sha256(userId).slice(0, 16);

const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
};

export const hashCalendarEvent = (event: GoogleEventBody): string => sha256(stableJson(event));

export const calendarJobIdempotencyKey = (
  operation: "delete" | "upsert",
  entityType: CalendarEntityType,
  entityId: string,
  payloadHash: string,
): string => `calendar:${operation}:${entityType}:${entityId}:${payloadHash}`;

const extendedProperties = (entity: CalendarEntity) => ({
  private: {
    akademikzihinEntityId: entity.id,
    akademikzihinEntityType: entity.type,
    akademikzihinUserIdHash: calendarUserHash(entity.userId),
    akademikzihinVersion: "1",
  },
});

const addMinutes = (value: string, minutes: number): string =>
  new Date(new Date(value).getTime() + minutes * 60_000).toISOString();

const firstScheduleDate = (startDate: string, dayOfWeek: number): string => {
  const start = new Date(`${startDate}T12:00:00Z`);
  const delta = (dayOfWeek - start.getUTCDay() + 7) % 7;
  start.setUTCDate(start.getUTCDate() + delta);
  return start.toISOString().slice(0, 10);
};

const rruleUntil = (endDate: string, timeZone: string): string =>
  localDateTimeToUtc(`${endDate}T23:59`, timeZone)
    .replace(/[-:]/gu, "")
    .replace(/\.\d{3}Z$/u, "Z");

const dayCodes = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

export const mapCalendarEntity = (
  entity: CalendarEntity,
  options: {
    readonly appUrl: string;
    readonly assignmentMinutes: number;
    readonly examMinutes: number;
    readonly timeZone: string;
  },
): GoogleEventBody => {
  const id = deterministicGoogleEventId(entity.userId, entity.type, entity.id);
  const common = {
    extendedProperties: extendedProperties(entity),
    id,
    visibility: "default" as const,
  };
  if (entity.type === "assignment") {
    return {
      ...common,
      description: [
        `Ders: ${entity.courseName ?? "Genel"}`,
        `Öncelik: ${entity.priority}`,
        `Durum: ${entity.status}`,
        `Kaynak: ${options.appUrl}/assignments`,
        "AkademikZihin tarafından oluşturuldu.",
      ].join("\n"),
      end: {
        dateTime: addMinutes(entity.dueAt, options.assignmentMinutes),
        timeZone: options.timeZone,
      },
      start: { dateTime: new Date(entity.dueAt).toISOString(), timeZone: options.timeZone },
      summary: `${entity.status === "completed" ? "✓ " : ""}Teslim: ${entity.title}`,
      transparency: "transparent",
    };
  }
  if (entity.type === "exam") {
    return {
      ...common,
      description: [
        `Ders: ${entity.courseName}`,
        `Sınav türü: ${entity.examType}`,
        ...(entity.targetGrade === null ? [] : [`Hedef not: ${entity.targetGrade}`]),
        `Kaynak: ${options.appUrl}/exams`,
        "AkademikZihin tarafından oluşturuldu. Varsayılan sınav süresi kullanılır.",
      ].join("\n"),
      end: { dateTime: addMinutes(entity.examAt, options.examMinutes), timeZone: options.timeZone },
      ...(entity.location ? { location: entity.location } : {}),
      start: { dateTime: new Date(entity.examAt).toISOString(), timeZone: options.timeZone },
      summary: `Sınav: ${entity.title}`,
      transparency: "opaque",
    };
  }
  if (entity.type === "study_task") {
    return {
      ...common,
      description: [
        `Ders: ${entity.courseName ?? "Genel"}`,
        `Durum: ${entity.status}`,
        `Kaynak: ${options.appUrl}/study-plan`,
        "Kullanıcı onaylı AkademikZihin çalışma planı.",
      ].join("\n"),
      end: { dateTime: new Date(entity.scheduledEnd).toISOString(), timeZone: options.timeZone },
      start: {
        dateTime: new Date(entity.scheduledStart).toISOString(),
        timeZone: options.timeZone,
      },
      summary: `Çalışma: ${entity.title}`,
      transparency: "opaque",
    };
  }
  const firstDate = firstScheduleDate(entity.startDate, entity.dayOfWeek);
  const recurrence = `RRULE:FREQ=WEEKLY;BYDAY=${dayCodes[entity.dayOfWeek] ?? "MO"}${
    entity.endDate ? `;UNTIL=${rruleUntil(entity.endDate, options.timeZone)}` : ""
  }`;
  return {
    ...common,
    description: `AkademikZihin tarafından oluşturuldu.\nKaynak: ${options.appUrl}/schedule`,
    end: { dateTime: `${firstDate}T${entity.endTime.slice(0, 8)}`, timeZone: options.timeZone },
    ...(entity.location ? { location: entity.location } : {}),
    recurrence: [recurrence],
    start: { dateTime: `${firstDate}T${entity.startTime.slice(0, 8)}`, timeZone: options.timeZone },
    summary: entity.courseName,
    transparency: "opaque",
  };
};

export const retryDelaySeconds = (attempt: number, seed: string): number => {
  const boundedAttempt = Math.max(1, Math.min(attempt, 8));
  const base = Math.min(30 * 2 ** (boundedAttempt - 1), 3_600);
  const jitter = Number.parseInt(sha256(seed).slice(0, 4), 16) % Math.max(1, Math.floor(base / 4));
  return base + jitter;
};

export const safeGoogleCalendarLink = (value: string | null): string | null => {
  if (!value) return null;
  try {
    const url = new URL(value);
    const trusted =
      url.hostname === "calendar.google.com" ||
      (url.hostname === "www.google.com" && url.pathname.startsWith("/calendar/"));
    return url.protocol === "https:" && trusted ? url.toString() : null;
  } catch {
    return null;
  }
};
