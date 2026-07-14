import type { Metadata } from "next";
import Link from "next/link";

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState, StatusBadge } from "@/components/ui/states";
import { toggleCourseAction } from "@/features/courses/actions";
import { CourseForm } from "@/features/courses/components/course-form";
import { listCourses } from "@/features/courses/queries";

export const metadata: Metadata = { title: "Dersler" };

export default async function CoursesPage() {
  const courses = await listCourses();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Akademik düzen</p>
          <h1>Dersler</h1>
          <p className="muted">Döneminizdeki dersleri ve temel bilgilerini yönetin.</p>
        </div>
      </header>
      <section className="panel" aria-labelledby="new-course-title">
        <h2 id="new-course-title">Yeni ders</h2>
        <CourseForm />
      </section>
      <section aria-labelledby="course-list-title">
        <h2 id="course-list-title">Ders listeniz</h2>
        {courses.length === 0 ? (
          <EmptyState
            description="İlk dersinizi ekleyerek programınızı oluşturmaya başlayın."
            title="Henüz ders yok"
          />
        ) : (
          <div className="card-grid">
            {courses.map((course) => (
              <article
                className="entity-card"
                key={course.id}
                style={{ borderTopColor: course.color ?? undefined }}
              >
                <div className="card-heading">
                  <div>
                    <p className="overline">{course.code ?? "Ders"}</p>
                    <h3>
                      <Link href={`/courses/${course.id}`}>{course.name}</Link>
                    </h3>
                  </div>
                  <StatusBadge tone={course.is_active ? "success" : "neutral"}>
                    {course.is_active ? "Aktif" : "Arşivde"}
                  </StatusBadge>
                </div>
                <p className="muted">{course.instructor ?? "Öğretim elemanı belirtilmedi"}</p>
                <dl className="inline-stats">
                  <div>
                    <dt>Kredi</dt>
                    <dd>{course.credit ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>AKTS</dt>
                    <dd>{course.ects ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Zorluk</dt>
                    <dd>{course.difficulty_level}/5</dd>
                  </div>
                </dl>
                <div className="card-actions">
                  <Link className="button button-secondary" href={`/courses/${course.id}`}>
                    Ayrıntılar
                  </Link>
                  <ConfirmationDialog
                    action={toggleCourseAction}
                    confirmLabel={course.is_active ? "Arşivle" : "Etkinleştir"}
                    description={
                      course.is_active
                        ? "Ders listede arşivlenmiş olarak kalacak."
                        : "Ders yeniden etkin derslerde görünecek."
                    }
                    fields={{ id: course.id, is_active: String(!course.is_active) }}
                    title={course.is_active ? "Dersi arşivle?" : "Dersi etkinleştir?"}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
