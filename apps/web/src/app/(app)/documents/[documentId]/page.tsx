import Link from "next/link";
import { notFound } from "next/navigation";

import { deleteDocumentAction, retryDocumentAction } from "@/features/documents/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function DocumentDetail({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  const user = await requireAuthenticatedUser();
  const s = await createClient();
  const [{ data: doc }, { data: pages }, { data: chunks }] = await Promise.all([
    s.from("documents").select("*").eq("id", documentId).eq("user_id", user.id).maybeSingle(),
    s.from("document_pages").select("*").eq("document_id", documentId).order("page_number"),
    s.from("document_chunks").select("id").eq("document_id", documentId),
  ]);
  if (!doc) notFound();
  const { data: signed } = await createAdminClient()
    .storage.from("academic-documents")
    .createSignedUrl(doc.storage_path, 300);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">{doc.status}</p>
          <h1>{doc.title}</h1>
          <p>
            {doc.mime_type} · {doc.page_count ?? "—"} sayfa · {chunks?.length ?? 0} parça
          </p>
        </div>
        {signed?.signedUrl ? (
          <a className="button" href={signed.signedUrl}>
            5 dk erişim
          </a>
        ) : null}
        <Link className="button button-secondary" href={`/documents/${doc.id}/summary`}>
          Öğrenme araçları
        </Link>
        <Link className="button button-secondary" href={`/documents/${doc.id}/ask`}>
          Bu belgeye sor
        </Link>
      </header>
      {doc.status === "failed" ? (
        <form action={retryDocumentAction}>
          <input type="hidden" name="document_id" value={doc.id} />
          <button className="button">Yeniden dene</button>
        </form>
      ) : null}
      <section className="panel">
        <h2>Çıkarılan içerik</h2>
        {pages?.map((p) => (
          <article key={p.id}>
            <h3>Sayfa {p.page_number}</h3>
            <p>{p.content}</p>
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>Kaynak parçaları</h2>
        {chunks?.map((chunk) => (
          <p id={`chunk-${chunk.id}`} key={chunk.id}>
            Parça {chunk.id.slice(0, 8)}
          </p>
        ))}
      </section>
      <form action={deleteDocumentAction}>
        <input type="hidden" name="document_id" value={doc.id} />
        <button className="button button-ghost">Belgeyi ve türevlerini sil</button>
      </form>
    </div>
  );
}
