import Link from "next/link";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export default async function StudyHistoryPage() {
  const user = await requireAuthenticatedUser();
  const { data } = await (
    await createClient()
  )
    .from("study_sessions")
    .select("*")
    .eq("user_id", user.id)
    .order("started_at", { ascending: false })
    .limit(100);
  const total = (data ?? []).reduce((n, x) => n + x.total_focus_seconds, 0);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Odak analizi</p>
          <h1>Çalışma geçmişi</h1>
          <p className="muted">Toplam {Math.round(total / 60)} dakika</p>
        </div>
        <Link className="button" href="/study-session">
          Yeni oturum
        </Link>
      </header>
      <section className="panel">
        {data?.length ? (
          data.map((x) => (
            <article className="subtle-card" key={x.id}>
              <h3>{x.method}</h3>
              <p>
                {x.status} · {Math.round(x.total_focus_seconds / 60)} dk · {x.interruption_count}{" "}
                kesinti · Odak {x.focus_rating ?? "—"}/5
              </p>
              <Link href={`/study-session/${x.id}`}>Ayrıntı</Link>
            </article>
          ))
        ) : (
          <p>Henüz oturum yok.</p>
        )}
      </section>
    </div>
  );
}
