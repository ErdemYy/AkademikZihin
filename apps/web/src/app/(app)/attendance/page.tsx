import Link from "next/link";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function AttendancePage() {
  const user = await requireAuthenticatedUser();
  const s = await createClient();
  const [{ data: courses }, { data: sums }] = await Promise.all([
    s.from("courses").select("id,name").eq("user_id", user.id).eq("is_active", true),
    s.from("attendance_summaries").select("*").eq("user_id", user.id),
  ]);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Devam takibi</p>
          <h1>Devamsızlık</h1>
        </div>
      </header>
      <section className="card-grid">
        {courses?.map((c) => {
          const x = sums?.find((y) => y.course_id === c.id);
          return (
            <Link className="subtle-card" href={`/attendance/${c.id}`} key={c.id}>
              <h2>{c.name}</h2>
              <p>
                %{x?.attendance_percent ?? 100} · {x?.risk_status ?? "safe"} · Kalan{" "}
                {x?.remaining_absences ?? 0}
              </p>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
