import Link from "next/link";

import {
  confirmEmailExtractionAction,
  rejectEmailExtractionAction,
  saveEmailExtractionAction,
} from "@/features/email/actions";
import { getEmailExtraction } from "@/features/email/queries";

export default async function EmailExtractionPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { courses, extraction } = await getEmailExtraction(id);
  const payload = extraction.parsed_payload as Record<string, unknown>;
  const message = extraction.email_messages;
  const editable = ["draft", "needs_clarification", "awaiting_confirmation"].includes(
    extraction.status,
  );
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">
            {extraction.extraction_type} · {extraction.status}
          </p>
          <h1>{String(payload.title ?? message?.subject ?? "Akademik taslak")}</h1>
          <p className="muted">
            {message?.sender_name || message?.sender_address} · {message?.received_at}
          </p>
        </div>
      </header>
      <section className="panel">
        <h2>Kaynak</h2>
        <p>{message?.safe_excerpt || extraction.source_excerpt}</p>
      </section>
      <form action={saveEmailExtractionAction} className="panel form-grid">
        <input name="extraction_id" type="hidden" value={id} />
        <label>
          Başlık
          <input
            defaultValue={String(payload.title ?? "")}
            disabled={!editable}
            name="title"
            required
          />
        </label>
        <label>
          Ders
          <select
            defaultValue={String(payload.courseId ?? "")}
            disabled={!editable}
            name="course_id"
          >
            <option value="">Eşleşme yok</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.code || course.name} — {course.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Açıklama
          <textarea
            defaultValue={String(payload.description ?? "")}
            disabled={!editable}
            name="description"
          />
        </label>
        <label>
          Ödev son tarihi
          <input
            defaultValue={String(payload.dueAt ?? "")}
            disabled={!editable}
            name="due_at"
            type="datetime-local"
          />
        </label>
        <label>
          Sınav tarihi
          <input
            defaultValue={String(payload.examAt ?? "")}
            disabled={!editable}
            name="exam_at"
            type="datetime-local"
          />
        </label>
        <label>
          Sınav türü
          <input
            defaultValue={String(payload.examType ?? "other")}
            disabled={!editable}
            name="exam_type"
          />
        </label>
        <label>
          Konum
          <input
            defaultValue={String(payload.location ?? "")}
            disabled={!editable}
            name="location"
          />
        </label>
        {editable ? (
          <button className="button" type="submit">
            Taslağı kaydet
          </button>
        ) : null}
      </form>
      {editable ? (
        <div className="button-row">
          <form action={confirmEmailExtractionAction}>
            <input name="extraction_id" type="hidden" value={id} />
            <button className="button" type="submit">
              Onayla
            </button>
          </form>
          <form action={rejectEmailExtractionAction}>
            <input name="extraction_id" type="hidden" value={id} />
            <button className="button secondary" type="submit">
              Reddet
            </button>
          </form>
        </div>
      ) : extraction.created_entity_id ? (
        <Link href={extraction.created_entity_type === "exam" ? "/exams" : "/assignments"}>
          Oluşturulan akademik kayda git
        </Link>
      ) : null}
    </div>
  );
}
