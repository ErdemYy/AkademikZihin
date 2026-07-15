import Link from "next/link";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function GradesPage() {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const [{ data }, { data: gpa }] = await Promise.all([
    supabase
      .from("courses")
      .select("id,name,code,credit")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name"),
    supabase.rpc("gpa_snapshot"),
  ]);
  const aggregate = gpa as { creditGpa?: number | null; ectsGpa?: number | null } | null;
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Akademik başarı</p>
          <h1>Notlar</h1>
          <p className="muted">Ağırlıklı ortalama, hedef not ve eksik bileşenler.</p>
          <p>
            Kredi GNO: {aggregate?.creditGpa ?? "—"} · AKTS GNO: {aggregate?.ectsGpa ?? "—"}
          </p>
        </div>
      </header>
      <section className="card-grid">
        {data?.map((x) => (
          <Link className="subtle-card" href={`/grades/${x.id}`} key={x.id}>
            <h2>{x.name}</h2>
            <p>
              {x.code ?? "Ders"} · {x.credit ?? 0} kredi
            </p>
          </Link>
        ))}
      </section>
    </div>
  );
}
