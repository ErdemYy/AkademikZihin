import { APP_NAME, DEFAULT_TIMEZONE } from "@akademikzihin/config";
import { loadAppEnvironment } from "@akademikzihin/validation";

const capabilities = [
  "Next.js App Router ve strict TypeScript",
  "Ortak paketler ve ortam doğrulaması",
  "Açık/koyu tema ve erişilebilir temel yapı",
] as const;

export default function HomePage() {
  const environment = loadAppEnvironment(process.env);

  return (
    <main className="page-shell">
      <section className="hero" aria-labelledby="page-title">
        <div className="eyebrow">FAZ 1 · Yerel geliştirme altyapısı</div>
        <h1 id="page-title">{APP_NAME}</h1>
        <p className="lead">Yapay zekâ destekli kişisel üniversite asistanı</p>
        <p className="summary">
          Temel uygulama iskeleti hazır. Akademik özellikler ve gerçek servis bağlantıları sonraki
          fazlarda, kullanıcı onayıyla eklenecek.
        </p>
      </section>

      <section className="status-card" aria-labelledby="status-title">
        <div>
          <p className="status-label" id="status-title">
            Sistem durumu
          </p>
          <p className="status-value">
            <span className="status-dot" aria-hidden="true" /> Geliştirme ortamı hazır
          </p>
        </div>
        <dl className="status-details">
          <div>
            <dt>Ortam</dt>
            <dd>{environment.APP_ENV}</dd>
          </div>
          <div>
            <dt>Saat dilimi</dt>
            <dd>{DEFAULT_TIMEZONE}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="foundation-title">
        <h2 id="foundation-title">Bu fazdaki temel</h2>
        <ul className="capability-grid">
          {capabilities.map((capability) => (
            <li key={capability}>{capability}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
