import type { Metadata } from "next";

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState } from "@/components/ui/states";
import { listCalendarSyncStates } from "@/features/calendar/queries";
import { CalendarSyncStatus } from "@/features/calendar/sync-status";
import { listCourses } from "@/features/courses/queries";
import { deleteScheduleAction } from "@/features/schedule/actions";
import { ScheduleForm } from "@/features/schedule/components/schedule-form";
import { listSchedules } from "@/features/schedule/queries";
import { DAY_LABELS, SCHEDULE_TYPE_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Ders programı" };

export default async function SchedulePage() {
  const [courses, schedules] = await Promise.all([listCourses(true), listSchedules()]);
  const scheduleSyncStates = await listCalendarSyncStates(
    "course_schedule",
    schedules.map((item) => item.id),
  );
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Haftalık görünüm</p>
          <h1>Ders programı</h1>
          <p className="muted">
            Aynı gün ve saat aralığındaki dersler kaydedilmeden önce uyarılır.
          </p>
        </div>
      </header>
      <section className="panel">
        <h2>Programa ders ekle</h2>
        {courses.length ? (
          <ScheduleForm courses={courses} />
        ) : (
          <EmptyState
            description="Program oluşturmadan önce etkin bir ders ekleyin."
            title="Etkin ders gerekli"
          />
        )}
      </section>
      <section>
        <h2>Haftalık program</h2>
        {schedules.length === 0 ? (
          <EmptyState
            description="Program kayıtlarınız burada günlere göre sıralanacak."
            title="Programınız boş"
          />
        ) : (
          <div className="schedule-list">
            {schedules.map((item) => (
              <article className="schedule-card" key={item.id}>
                <div className="schedule-time">
                  <strong>{DAY_LABELS[item.day_of_week]}</strong>
                  <span>
                    {item.start_time.slice(0, 5)}–{item.end_time.slice(0, 5)}
                  </span>
                </div>
                <div className="schedule-body">
                  <p className="overline">{SCHEDULE_TYPE_LABELS[item.schedule_type]}</p>
                  <h3>{item.courses?.name}</h3>
                  <p className="muted">{item.location ?? "Konum belirtilmedi"}</p>
                  <CalendarSyncStatus
                    entityId={item.id}
                    entityType="course_schedule"
                    state={scheduleSyncStates.get(item.id)}
                  />
                  <details>
                    <summary>Düzenle</summary>
                    <ScheduleForm courses={courses} schedule={item} />
                  </details>
                </div>
                <ConfirmationDialog
                  action={deleteScheduleAction}
                  confirmLabel="Sil"
                  description="Bu program kaydı kalıcı olarak silinecek."
                  fields={{ id: item.id }}
                  title="Program kaydını sil?"
                  tone="danger"
                />
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
