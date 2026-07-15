import { retryCalendarEntityAction } from "./actions";
import type { CalendarSyncState } from "./queries";

const labels = {
  conflict: "Takvimde değişiklik algılandı",
  failed: "Senkronizasyon başarısız",
  no_connection: "Takvim bağlantısı yok",
  not_eligible: "Takvime uygun değil",
  pending: "Senkronizasyon bekliyor",
  synced: "Takvime eklendi",
} as const;

export function CalendarSyncStatus({
  entityId,
  entityType,
  state,
}: {
  readonly entityId: string;
  readonly entityType: "assignment" | "course_schedule" | "exam";
  readonly state: CalendarSyncState | undefined;
}) {
  if (!state) return null;
  return (
    <div className="calendar-sync-status">
      <span className={`status-badge ${state.status === "synced" ? "status-success" : ""}`}>
        {labels[state.status]}
      </span>
      {state.htmlLink ? (
        <a href={state.htmlLink} target="_blank" rel="noopener noreferrer">
          Google Calendar’da aç
        </a>
      ) : null}
      {!["no_connection", "not_eligible", "conflict"].includes(state.status) ? (
        <form action={retryCalendarEntityAction}>
          <input name="entityId" type="hidden" value={entityId} />
          <input name="entityType" type="hidden" value={entityType} />
          <button className="text-button" type="submit">
            Yeniden senkronize et
          </button>
        </form>
      ) : null}
    </div>
  );
}
