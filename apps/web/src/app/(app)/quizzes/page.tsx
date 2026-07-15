import Link from "next/link";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function QuizzesPage() {
  const user = await requireAuthenticatedUser();
  const { data } = await (
    await createClient()
  )
    .from("quizzes")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Aktif hatırlama</p>
          <h1>Testler</h1>
        </div>
      </header>
      <section className="card-grid">
        {data?.map((x) => (
          <Link className="subtle-card" href={`/quizzes/${x.id}`} key={x.id}>
            <h2>{x.title}</h2>
            <p>
              {x.question_count} soru · {x.quiz_type} · {x.provider_mode}
            </p>
          </Link>
        ))}
      </section>
    </div>
  );
}
