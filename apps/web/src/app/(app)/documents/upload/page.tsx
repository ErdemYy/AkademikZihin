import { uploadDocumentAction } from "@/features/documents/actions";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function DocumentUploadPage() {
  const user = await requireAuthenticatedUser();
  const { data } = await (
    await createClient()
  )
    .from("courses")
    .select("id,name")
    .eq("user_id", user.id)
    .eq("is_active", true);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Güvenli yükleme</p>
          <h1>Belge yükle</h1>
        </div>
      </header>
      <form action={uploadDocumentAction} className="panel form-stack">
        <label>
          Başlık
          <input name="title" maxLength={300} />
        </label>
        <label>
          Ders
          <select name="course_id">
            <option value="">Genel</option>
            {data?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Dosya
          <input name="file" type="file" required accept=".pdf,.docx,.pptx,.txt,.png,.jpg,.jpeg" />
        </label>
        <p className="muted">
          PDF, DOCX, PPTX, TXT veya görsel. MIME, uzantı ve dosya imzası birlikte doğrulanır.
        </p>
        <button className="button">Yükle ve işle</button>
      </form>
    </div>
  );
}
