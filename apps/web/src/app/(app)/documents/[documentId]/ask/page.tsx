import { notFound } from "next/navigation";

import { askSourcesAction } from "@/features/rag/actions";
import { createClient } from "@/lib/supabase/server";

export default async function AskOneDocumentPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  const { data: document } = await (
    await createClient()
  )
    .from("documents")
    .select("id,title,page_count,status")
    .eq("id", documentId)
    .maybeSingle();
  if (!document) notFound();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Tek belge · {document.page_count ?? "—"} sayfa</p>
          <h1>{document.title}</h1>
        </div>
      </header>
      <form action={askSourcesAction} className="panel form-stack">
        <input type="hidden" name="document_id" value={document.id} />
        <input type="hidden" name="search_method" value="hybrid" />
        <label>
          Bu belgeye sorun
          <textarea name="question" minLength={2} maxLength={2000} required rows={5} />
        </label>
        <button className="button" disabled={document.status !== "ready"}>
          Kaynaklarda ara
        </button>
      </form>
    </div>
  );
}
