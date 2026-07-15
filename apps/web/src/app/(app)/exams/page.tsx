import type { Metadata } from "next";
import { z } from "zod";

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState } from "@/components/ui/states";
import { listCalendarSyncStates } from "@/features/calendar/queries";
import { CalendarSyncStatus } from "@/features/calendar/sync-status";
import { listCourses } from "@/features/courses/queries";
import { deleteExamAction } from "@/features/exams/actions";
import { ExamForm } from "@/features/exams/components/exam-form";
import { listExams } from "@/features/exams/queries";
import { daysUntil, formatDateTime } from "@/lib/date-time";
import { EXAM_TYPE_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Sınavlar" };

export default async function ExamsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ course?: string }>;
}) {
  const params = await searchParams;
  const courses = await listCourses();
  const courseFilter = z.string().uuid().safeParse(params.course);
  const exams = await listExams(courseFilter.success ? courseFilter.data : undefined);
  const examSyncStates = await listCalendarSyncStates(
    "exam",
    exams.map((item) => item.id),
  );
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Hazırlık takibi</p>
          <h1>Sınavlar</h1>
          <p className="muted">Yaklaşan sınavları ve hazırlık düzeyinizi takip edin.</p>
        </div>
      </header>
      <section className="panel">
        <h2>Yeni sınav</h2>
        {courses.length ? (
          <ExamForm courses={courses} />
        ) : (
          <EmptyState
            description="Sınav eklemek için önce etkin bir ders oluşturun."
            title="Ders gerekli"
          />
        )}
      </section>
      <section>
        <div className="section-heading">
          <h2>Sınav takvimi</h2>
          <form className="filter-bar">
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
            <button className="button button-secondary" type="submit">
              Filtrele
            </button>
          </form>
        </div>
        {exams.length === 0 ? (
          <EmptyState
            description="Sınav kayıtlarınız tarih sırasıyla burada görünecek."
            title="Sınav bulunamadı"
          />
        ) : (
          <div className="card-grid">
            {exams.map((exam) => {
              const remaining = daysUntil(exam.exam_at);
              return (
                <article className="entity-card" key={exam.id}>
                  <div className="card-heading">
                    <div>
                      <p className="overline">{exam.courses?.name}</p>
                      <h3>{exam.title}</h3>
                    </div>
                    <strong>
                      {remaining < 0 ? "Geçti" : remaining === 0 ? "Bugün" : `${remaining} gün`}
                    </strong>
                  </div>
                  <p>
                    {EXAM_TYPE_LABELS[exam.exam_type]} · {formatDateTime(exam.exam_at)}
                  </p>
                  <p className="muted">{exam.location ?? "Konum belirtilmedi"}</p>
                  <p className="muted">
                    Google Calendar’da yapılandırılmış varsayılan sınav süresi kullanılır.
                  </p>
                  <dl className="inline-stats">
                    <div>
                      <dt>Hazırlık</dt>
                      <dd>{exam.preparation_level}/5</dd>
                    </div>
                    <div>
                      <dt>Hedef</dt>
                      <dd>{exam.target_grade ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Ağırlık</dt>
                      <dd>{exam.weight_percent ? `%${exam.weight_percent}` : "—"}</dd>
                    </div>
                  </dl>
                  <CalendarSyncStatus
                    entityId={exam.id}
                    entityType="exam"
                    state={examSyncStates.get(exam.id)}
                  />
                  <div className="card-actions">
                    <details>
                      <summary>Düzenle</summary>
                      <ExamForm courses={courses} exam={exam} />
                    </details>
                    <ConfirmationDialog
                      action={deleteExamAction}
                      confirmLabel="Sınavı sil"
                      description="Bu sınav kalıcı olarak silinecek."
                      fields={{ id: exam.id }}
                      title="Sınavı sil?"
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
