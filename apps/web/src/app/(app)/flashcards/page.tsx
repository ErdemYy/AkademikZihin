import Link from "next/link";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function FlashcardsPage() {
  const user = await requireAuthenticatedUser();
  const { data } = await (
    await createClient()
  )
    .from("flashcards")
    .select("*")
    .eq("user_id", user.id)
    .order("due_at");
  const due = data?.filter((x) => new Date(x.due_at) <= new Date()).length ?? 0;
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Aralıklı tekrar</p>
          <h1>Bilgi kartları</h1>
          <p>{due} kart bugün bekliyor.</p>
        </div>
        <Link className="button" href="/flashcards/review">
          Tekrara başla
        </Link>
      </header>
      <section className="panel">
        {data?.map((x) => (
          <p key={x.id}>
            {x.front} · {x.interval_days} gün · EF {x.ease_factor}
          </p>
        ))}
      </section>
    </div>
  );
}
