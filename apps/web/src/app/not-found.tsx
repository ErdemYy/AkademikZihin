import Link from "next/link";

export default function NotFound() {
  return (
    <main className="state-page" id="main-content">
      <p className="eyebrow">404</p>
      <h1>Aradığınız sayfa bulunamadı.</h1>
      <Link className="button" href="/dashboard">
        Genel bakışa dön
      </Link>
    </main>
  );
}
