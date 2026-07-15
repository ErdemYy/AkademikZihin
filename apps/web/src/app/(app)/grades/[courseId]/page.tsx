import { notFound } from "next/navigation";

import { saveGradeComponentAction } from "@/features/grades/actions";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function GradeDetail({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const user = await requireAuthenticatedUser();
  const s = await createClient();
  const [{ data: course }, { data: rows }, { data: snapshot }] = await Promise.all([
    s.from("courses").select("name").eq("id", courseId).eq("user_id", user.id).maybeSingle(),
    s.from("grade_components").select("*").eq("course_id", courseId).order("occurred_on"),
    s.rpc("course_grade_snapshot", { p_course_id: courseId }),
  ]);
  if (!course) notFound();
  const v = snapshot as Record<string, unknown>;
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Not hesabı</p>
          <h1>{course.name}</h1>
          <p>
            Güncel: {String(v.currentAverage ?? "—")} · Hedef: {String(v.targetScore)} · Kalan için
            gereken: {String(v.neededOnRemaining ?? "—")} · En yüksek: {String(v.maximumPossible)}
          </p>
        </div>
      </header>
      <section className="panel">
        {rows?.map((x) => (
          <p key={x.id}>
            {x.name} · %{x.weight} · {x.earned_score ?? "—"}/{x.max_score}
          </p>
        ))}
      </section>
      <form action={saveGradeComponentAction} className="panel form-stack">
        <input type="hidden" name="course_id" value={courseId} />
        <label>
          Ad
          <input name="name" required />
        </label>
        <label>
          Tür
          <select name="category">
            <option value="midterm">Vize</option>
            <option value="final">Final</option>
            <option value="assignment">Ödev</option>
            <option value="other">Diğer</option>
          </select>
        </label>
        <label>
          Ağırlık
          <input name="weight" type="number" min="0" max="100" required />
        </label>
        <label>
          En yüksek
          <input name="max_score" type="number" defaultValue="100" min="1" required />
        </label>
        <label>
          Alınan
          <input name="earned_score" type="number" min="0" />
        </label>
        <button className="button">Bileşen ekle</button>
      </form>
    </div>
  );
}
