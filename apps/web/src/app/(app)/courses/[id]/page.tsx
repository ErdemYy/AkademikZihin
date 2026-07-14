import type { Metadata } from "next";

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { deleteCourseAction } from "@/features/courses/actions";
import { CourseForm } from "@/features/courses/components/course-form";
import { getCourse } from "@/features/courses/queries";

export const metadata: Metadata = { title: "Ders ayrıntıları" };

export default async function CourseDetailsPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const course = await getCourse(id);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">{course.code ?? "Ders"}</p>
          <h1>{course.name}</h1>
          <p className="muted">Ders bilgilerini düzenleyin.</p>
        </div>
      </header>
      <section className="panel">
        <h2>Ders bilgileri</h2>
        <CourseForm course={course} />
      </section>
      <section className="danger-zone" aria-labelledby="danger-title">
        <h2 id="danger-title">Dersi sil</h2>
        <p>Bu işlem derse bağlı program ve sınav kayıtlarını da kalıcı olarak siler.</p>
        <ConfirmationDialog
          action={deleteCourseAction}
          confirmLabel="Dersi kalıcı olarak sil"
          description="Bu işlem geri alınamaz. Bağlı kayıtlar da etkilenecektir."
          fields={{ id: course.id }}
          title="Dersi silmek istediğinize emin misiniz?"
          tone="danger"
        />
      </section>
    </div>
  );
}
