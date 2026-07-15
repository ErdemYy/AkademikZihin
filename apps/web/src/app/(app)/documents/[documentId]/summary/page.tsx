import { notFound } from "next/navigation";

import { generateLearningAction } from "@/features/learning/actions";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function SummaryPage({ params }: { params: Promise<{ documentId: string }> }) {
  const { documentId } = await params;
  const user = await requireAuthenticatedUser();
  const s = await createClient();
  const [{ data: doc }, { data: sums }, { data: concepts }] = await Promise.all([
    s
      .from("documents")
      .select("title,status")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .maybeSingle(),
    s.from("document_summaries").select("*").eq("document_id", documentId),
    s
      .from("concepts")
      .select("*")
      .eq("document_id", documentId)
      .order("importance", { ascending: false }),
  ]);
  if (!doc) notFound();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Kaynak izli öğrenme</p>
          <h1>{doc.title}</h1>
        </div>
      </header>
      <section className="panel">
        <div className="form-actions">
          {(["summary", "concepts", "quiz", "flashcards"] as const).map((type) => (
            <form action={generateLearningAction} key={type}>
              <input type="hidden" name="document_id" value={documentId} />
              <button className="button button-secondary" name="type" value={type}>
                {type} üret
              </button>
            </form>
          ))}
        </div>
        <p className="muted">Sağlayıcı: mock. Ham prompt/yanıt saklanmaz.</p>
      </section>
      {sums?.map((x) => (
        <article className="panel" key={x.id}>
          <h2>Özet</h2>
          <p>{x.content}</p>
          <p>Kaynak sayfalar: {x.source_pages.join(", ")}</p>
        </article>
      ))}
      <section className="panel">
        <h2>Kavramlar</h2>
        {concepts?.map((x) => (
          <article key={x.id}>
            <h3>{x.name}</h3>
            <p>{x.definition}</p>
            <p>Sayfa {x.source_pages.join(", ")}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
