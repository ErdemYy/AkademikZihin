import { notFound } from "next/navigation";

import { saveAttendanceAction } from "@/features/grades/actions";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function AttendanceDetail({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  const user = await requireAuthenticatedUser();
  const s = await createClient();
  const [{ data: course }, { data: rows }, { data: sum }] = await Promise.all([
    s.from("courses").select("name").eq("id", courseId).eq("user_id", user.id).maybeSingle(),
    s
      .from("attendance_records")
      .select("*")
      .eq("course_id", courseId)
      .order("attendance_date", { ascending: false }),
    s.from("attendance_summaries").select("*").eq("course_id", courseId).maybeSingle(),
  ]);
  if (!course) notFound();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Devam ayrıntısı</p>
          <h1>{course.name}</h1>
          <p>
            %{sum?.attendance_percent ?? 100} · Risk: {sum?.risk_status ?? "safe"} · Kalan hak:{" "}
            {sum?.remaining_absences ?? 0}
          </p>
        </div>
      </header>
      <form action={saveAttendanceAction} className="panel form-stack">
        <input type="hidden" name="course_id" value={courseId} />
        <label>
          Tarih
          <input type="date" name="date" required />
        </label>
        <label>
          Durum
          <select name="status">
            <option value="present">Katıldı</option>
            <option value="late">Geç</option>
            <option value="absent">Yok</option>
            <option value="excused">Mazeretli</option>
            <option value="cancelled">İptal</option>
          </select>
        </label>
        <button className="button">Kaydet</button>
      </form>
      <section className="panel">
        {rows?.map((x) => (
          <p key={x.id}>
            {x.attendance_date} · {x.status}
          </p>
        ))}
      </section>
    </div>
  );
}
