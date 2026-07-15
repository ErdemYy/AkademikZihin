import Link from "next/link";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function DocumentsPage() {
  const user = await requireAuthenticatedUser();
  const { data } = await (
    await createClient()
  )
    .from("documents")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Kaynak kitaplığı</p>
          <h1>Belgeler</h1>
          <p className="muted">Özel bucket · en fazla 25 MB / 500 sayfa</p>
        </div>
        <Link className="button" href="/documents/upload">
          Belge yükle
        </Link>
      </header>
      <section className="card-grid">
        {data?.map((x) => (
          <Link href={`/documents/${x.id}`} className="subtle-card" key={x.id}>
            <h2>{x.title}</h2>
            <p>
              {x.status} · {x.page_count ?? "—"} sayfa · {(x.byte_size / 1024).toFixed(1)} KB
            </p>
          </Link>
        ))}
      </section>
    </div>
  );
}
