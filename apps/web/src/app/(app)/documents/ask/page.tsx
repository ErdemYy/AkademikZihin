import Link from "next/link";

import { askSourcesAction } from "@/features/rag/actions";
import { createClient } from "@/lib/supabase/server";

export default async function AskDocumentsPage() {
  const supabase = await createClient();
  const [{ data: documents }, { data: courses }, { data: conversations }] = await Promise.all([
    supabase
      .from("documents")
      .select("id,title,course_id,page_count")
      .eq("status", "ready")
      .order("title"),
    supabase.from("courses").select("id,name,code").order("name"),
    supabase
      .from("rag_conversations")
      .select("id,title,updated_at")
      .order("updated_at", { ascending: false })
      .limit(20),
  ]);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Kaynak tabanlı soru-cevap</p>
          <h1>Belgelerine soru sor</h1>
          <p>Yanıt yalnızca seçtiğin kaynaklardan üretilir ve belge/sayfa referansı gösterir.</p>
        </div>
      </header>
      <form action={askSourcesAction} className="panel form-stack">
        <label>
          Ders filtresi
          <select name="course_id" defaultValue="">
            <option value="">Tüm dersler</option>
            {courses?.map((course) => (
              <option key={course.id} value={course.id}>
                {course.code} · {course.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Belgeler</legend>
          {documents?.length ? (
            documents.map((document) => (
              <label key={document.id} className="checkbox-row">
                <input type="checkbox" name="document_id" value={document.id} />
                {document.title} · {document.page_count ?? "—"} sayfa
              </label>
            ))
          ) : (
            <p className="muted">Sorgulanabilir hazır belge bulunmuyor.</p>
          )}
        </fieldset>
        <label>
          Arama yöntemi
          <select name="search_method" defaultValue="hybrid">
            <option value="hybrid">Hybrid</option>
            <option value="semantic">Semantic</option>
            <option value="keyword">Keyword</option>
          </select>
        </label>
        <label>
          Sorun
          <textarea name="question" minLength={2} maxLength={2000} required rows={5} />
        </label>
        <button className="button" disabled={!documents?.length}>
          Kaynaklarda ara
        </button>
        <p className="muted">
          Mock AI yalnızca yerel geliştirmede etkindir; ham prompt ve model yanıtı saklanmaz.
        </p>
      </form>
      <section className="panel">
        <h2>Geçmiş konuşmalar</h2>
        {conversations?.length ? (
          <ul className="plain-list">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <Link href={`/rag/conversations/${conversation.id}`}>{conversation.title}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Henüz konuşma yok.</p>
        )}
      </section>
    </div>
  );
}
