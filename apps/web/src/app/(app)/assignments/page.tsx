import type { Metadata } from "next";

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState, StatusBadge } from "@/components/ui/states";
import {
  deleteAssignmentAction,
  updateAssignmentStatusAction,
} from "@/features/assignments/actions";
import { AssignmentForm } from "@/features/assignments/components/assignment-form";
import { parseAssignmentFilters } from "@/features/assignments/filters";
import { listAssignments } from "@/features/assignments/queries";
import {
  type AssignmentStatus,
  assignmentTransitionOptions,
} from "@/features/assignments/transitions";
import { listCalendarSyncStates } from "@/features/calendar/queries";
import { CalendarSyncStatus } from "@/features/calendar/sync-status";
import { listCourses } from "@/features/courses/queries";
import { daysUntil, formatDateTime } from "@/lib/date-time";
import { ASSIGNMENT_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Ödevler" };
const transitionLabel: Readonly<Record<AssignmentStatus, string>> = {
  cancelled: "İptal et",
  completed: "Tamamla",
  in_progress: "Başlat",
  overdue: "Gecikmiş",
  pending: "Yeniden aç",
  planned: "Planla",
};

export default async function AssignmentsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{
    course?: string;
    overdue?: string;
    priority?: string;
    sort?: string;
    status?: string;
  }>;
}) {
  const params = await searchParams;
  const courses = await listCourses();
  const filters = parseAssignmentFilters(params);
  const { sort } = filters;
  const assignments = await listAssignments(filters);
  const assignmentSyncStates = await listCalendarSyncStates(
    "assignment",
    assignments.map((item) => item.id),
    new Set(
      assignments
        .filter((item) => !item.due_at || item.status === "cancelled")
        .map((item) => item.id),
    ),
  );
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">İş takibi</p>
          <h1>Ödevler</h1>
          <p className="muted">Teslim tarihlerini, önceliği ve ilerlemeyi yönetin.</p>
        </div>
      </header>
      <section className="panel">
        <h2>Yeni ödev</h2>
        <AssignmentForm courses={courses} />
      </section>
      <section>
        <div className="section-heading">
          <h2>Ödev listesi</h2>
          <form className="filter-bar">
            <label>
              Durum
              <select defaultValue={params.status ?? ""} name="status">
                <option value="">Tümü</option>
                {Object.entries(ASSIGNMENT_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Öncelik
              <select defaultValue={params.priority ?? ""} name="priority">
                <option value="">Tümü</option>
                {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ders
              <select defaultValue={params.course ?? ""} name="course">
                <option value="">Tümü</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sıralama
              <select defaultValue={sort} name="sort">
                <option value="due">Teslim tarihi</option>
                <option value="priority">Öncelik</option>
                <option value="created">Oluşturma tarihi</option>
              </select>
            </label>
            <label className="checkbox-field">
              <input
                defaultChecked={params.overdue === "true"}
                name="overdue"
                type="checkbox"
                value="true"
              />
              Yalnız gecikenler
            </label>
            <button className="button button-secondary" type="submit">
              Filtrele
            </button>
          </form>
        </div>
        {assignments.length === 0 ? (
          <EmptyState
            description="Filtreye uyan bir ödev yok. Yeni bir ödev ekleyebilirsiniz."
            title="Ödev bulunamadı"
          />
        ) : (
          <div className="list-stack">
            {assignments.map((item) => {
              const remaining = item.due_at ? daysUntil(item.due_at) : null;
              const displayStatus =
                remaining !== null &&
                remaining < 0 &&
                !["completed", "cancelled"].includes(item.status)
                  ? "Gecikmiş"
                  : ASSIGNMENT_STATUS_LABELS[item.status];
              return (
                <article className="task-card" key={item.id}>
                  <div className="task-main">
                    <div className="card-heading">
                      <div>
                        <p className="overline">{item.courses?.name ?? "Genel"}</p>
                        <h3>{item.title}</h3>
                      </div>
                      <StatusBadge
                        tone={
                          item.status === "completed"
                            ? "success"
                            : remaining !== null && remaining < 0
                              ? "danger"
                              : "neutral"
                        }
                      >
                        {displayStatus}
                      </StatusBadge>
                    </div>
                    <p>{item.description ?? "Açıklama eklenmedi."}</p>
                    <div className="task-meta">
                      <span>{formatDateTime(item.due_at)}</span>
                      <span>{PRIORITY_LABELS[item.priority]} öncelik</span>
                      <span>%{item.progress_percent} tamamlandı</span>
                      {item.completed_at ? (
                        <span>Tamamlandı: {formatDateTime(item.completed_at)}</span>
                      ) : null}
                    </div>
                    <progress
                      aria-label={`${item.title} ilerlemesi`}
                      max="100"
                      value={item.progress_percent}
                    />
                    <CalendarSyncStatus
                      entityId={item.id}
                      entityType="assignment"
                      state={assignmentSyncStates.get(item.id)}
                    />
                  </div>
                  <div className="task-actions">
                    {assignmentTransitionOptions(item.status as AssignmentStatus).map((next) => (
                      <ConfirmationDialog
                        action={updateAssignmentStatusAction}
                        confirmLabel={transitionLabel[next]}
                        description="Ödev durumu hemen güncellenecek."
                        fields={{ id: item.id, status: next }}
                        key={next}
                        title="Ödev durumunu değiştir?"
                      />
                    ))}
                    <details>
                      <summary>Düzenle</summary>
                      <AssignmentForm assignment={item} courses={courses} />
                    </details>
                    <ConfirmationDialog
                      action={deleteAssignmentAction}
                      confirmLabel="Ödevi sil"
                      description="Bu ödev kalıcı olarak silinecek."
                      fields={{ id: item.id }}
                      title="Ödevi sil?"
                      tone="danger"
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
