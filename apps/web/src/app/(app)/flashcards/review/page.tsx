import { reviewFlashcardAction } from "@/features/learning/actions";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function ReviewPage() {
  const user = await requireAuthenticatedUser();
  const { data } = await (
    await createClient()
  )
    .from("flashcards")
    .select("*")
    .eq("user_id", user.id)
    .lte("due_at", new Date().toISOString())
    .order("due_at")
    .limit(1)
    .maybeSingle();
  if (!data)
    return (
      <div className="panel">
        <h1>Tekrar tamam</h1>
        <p>Bugün bekleyen kart yok.</p>
      </div>
    );
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">SM-2 tekrar</p>
          <h1>{data.front}</h1>
        </div>
      </header>
      <details className="panel">
        <summary>Yanıtı göster</summary>
        <p>{data.back}</p>
        <p>Kaynak sayfalar: {data.source_pages.join(", ")}</p>
      </details>
      <form action={reviewFlashcardAction} className="form-actions">
        <input type="hidden" name="flashcard_id" value={data.id} />
        <input type="hidden" name="version" value={data.version} />
        {[0, 1, 2, 3, 4, 5].map((q) => (
          <button className="button button-secondary" name="quality" value={q} key={q}>
            {q}
          </button>
        ))}
      </form>
    </div>
  );
}
