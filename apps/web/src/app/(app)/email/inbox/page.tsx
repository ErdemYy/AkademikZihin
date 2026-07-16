import { getEmailOverview } from "@/features/email/queries";

export default async function EmailInboxPage() {
  const { messages } = await getEmailOverview();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <h1>Güvenli gelen kutusu</h1>
          <p className="muted">Ham HTML, uzak görsel ve otomatik bağlantı açma yoktur.</p>
        </div>
      </header>
      <section className="card-grid">
        {messages.map((message) => (
          <article className="subtle-card" key={message.id}>
            <p className="overline">{message.sender_name || message.sender_address}</p>
            <h2>{message.subject}</h2>
            <p>{message.safe_excerpt}</p>
            <p className="muted">
              {message.received_at} · {message.classification ?? "analiz bekliyor"}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}
