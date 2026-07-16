import Link from "next/link";
import { notFound } from "next/navigation";

import { askSourcesAction } from "@/features/rag/actions";
import { createClient } from "@/lib/supabase/server";

export default async function RagConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  const supabase = await createClient();
  const [{ data: conversation }, { data: messages }, { data: citations }] = await Promise.all([
    supabase
      .from("rag_conversations")
      .select("id,title,course_id")
      .eq("id", conversationId)
      .maybeSingle(),
    supabase
      .from("rag_messages")
      .select("id,role,content,status,model,created_at")
      .eq("conversation_id", conversationId)
      .order("created_at"),
    supabase
      .from("rag_message_citations")
      .select(
        "assistant_message_id,document_id,document_chunk_id,page_number,citation_order,excerpt",
      )
      .order("citation_order"),
  ]);
  if (!conversation) notFound();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Kaynaklı konuşma</p>
          <h1>{conversation.title}</h1>
        </div>
        <Link className="button button-secondary" href="/documents/ask">
          Yeni konuşma
        </Link>
      </header>
      <section className="page-stack" aria-live="polite">
        {messages?.map((message) => {
          const sources =
            citations?.filter((citation) => citation.assistant_message_id === message.id) ?? [];
          return (
            <article className="panel" key={message.id}>
              <p className="eyebrow">{message.role === "user" ? "Siz" : "AkademikZihin"}</p>
              <p>{message.content}</p>
              {message.status === "insufficient_sources" ? (
                <p role="status" className="muted">
                  Kaynaklarda bulunamadı
                </p>
              ) : null}
              {sources.length ? (
                <div>
                  <h2>Kaynaklar</h2>
                  <ol>
                    {sources.map((source) => (
                      <li key={`${source.assistant_message_id}:${source.citation_order}`}>
                        <Link
                          href={`/documents/${source.document_id}#chunk-${source.document_chunk_id}`}
                        >
                          Sayfa {source.page_number}
                        </Link>
                        <p>{source.excerpt}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </article>
          );
        })}
      </section>
      <form action={askSourcesAction} className="panel form-stack">
        <input type="hidden" name="conversation_id" value={conversation.id} />
        <input type="hidden" name="course_id" value={conversation.course_id ?? ""} />
        <input type="hidden" name="search_method" value="hybrid" />
        <label>
          Takip sorusu
          <textarea name="question" minLength={2} maxLength={2000} required rows={4} />
        </label>
        <button className="button">Sor</button>
      </form>
    </div>
  );
}
