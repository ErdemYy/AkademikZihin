import Link from "next/link";

import { getEmailOverview } from "@/features/email/queries";

export default async function EmailPage() {
  const data = await getEmailOverview();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Güvenli akademik analiz</p>
          <h1>E-posta merkezi</h1>
          <p className="muted">Hiçbir ödev veya sınav açık onayınız olmadan oluşturulmaz.</p>
        </div>
      </header>
      <section className="card-grid">
        <Link className="subtle-card" href="/email/connections">
          <h2>Bağlantılar</h2>
          <p>{data.connections.length} hesap</p>
        </Link>
        <Link className="subtle-card" href="/email/inbox">
          <h2>Güvenli gelen kutusu</h2>
          <p>{data.messages.length} mesaj metadata kaydı</p>
        </Link>
        <Link className="subtle-card" href="/email/extractions">
          <h2>Onay bekleyen taslaklar</h2>
          <p>{data.extractions.filter((item) => item.status === "awaiting_confirmation").length}</p>
        </Link>
      </section>
    </div>
  );
}
