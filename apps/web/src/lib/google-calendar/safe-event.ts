import { createHash } from "node:crypto";

import type { GoogleEventResponse } from "./client";
import type { CalendarEntity, CalendarEntityType, GoogleEventBody } from "./mapping";

export interface SafeCalendarSnapshot {
  readonly location: string | null;
  readonly startAt: string;
  readonly title: string;
}

const cleanTitle = (entityType: CalendarEntityType, value: string): string => {
  if (entityType === "assignment") return value.replace(/^Teslim:\s*/iu, "").trim();
  if (entityType === "exam") return value.replace(/^Sınav:\s*/iu, "").trim();
  if (entityType === "study_task") return value.replace(/^Çalışma:\s*/iu, "").trim();
  return value.replace(/^Ders:\s*/iu, "").trim();
};

export const safeLocalSnapshot = (
  entity: CalendarEntity,
  event: GoogleEventBody,
): SafeCalendarSnapshot => ({
  location: "location" in entity ? (entity.location ?? null) : null,
  startAt: event.start.dateTime,
  title: entity.title.trim(),
});

export const safeRemoteSnapshot = (
  entityType: CalendarEntityType,
  event: GoogleEventResponse,
): SafeCalendarSnapshot | null => {
  const startAt = event.start?.dateTime;
  const title = event.summary ? cleanTitle(entityType, event.summary) : "";
  if (!startAt || !title) return null;
  return {
    location: entityType === "exam" ? event.location?.trim().slice(0, 200) || null : null,
    startAt: new Date(startAt).toISOString(),
    title: title.slice(0, 300),
  };
};

export const hashSafeCalendarSnapshot = (
  entityType: CalendarEntityType,
  snapshot: SafeCalendarSnapshot,
): string =>
  createHash("sha256")
    .update(
      JSON.stringify({
        entityType,
        location: snapshot.location,
        startAt: new Date(snapshot.startAt).toISOString(),
        title: snapshot.title,
      }),
    )
    .digest("hex");
