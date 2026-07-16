import Link from "next/link";

import { getEmailOverview } from "@/features/email/queries";

export default async function EmailExtractionsPage() {
  const { extractions } = await getEmailOverview();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <h1>Akademik taslaklar</h1>
          <p className="muted">Kaynağı inceleyin, düzenleyin ve yalnızca doğruysa onaylayın.</p>
        </div>
      </header>
      <section className="card-grid">
        {extractions.map((item) => (
          <Link className="subtle-card" href={`/email/extractions/${item.id}`} key={item.id}>
            <p className="overline">
              {item.extraction_type} · {item.status}
            </p>
            <h2>{item.source_excerpt || "Kaynak özeti"}</h2>
            <p className="muted">Güven: %{Math.round(Number(item.confidence) * 100)}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
