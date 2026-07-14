import { APP_NAME } from "@akademikzihin/config";
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="landing" id="main-content">
      <nav className="public-nav" aria-label="Ana menü">
        <Link className="brand" href="/">
          {APP_NAME}
        </Link>
        <div className="nav-actions">
          <Link className="button button-ghost" href="/auth/login">
            Giriş yap
          </Link>
          <Link className="button" href="/auth/register">
            Ücretsiz başla
          </Link>
        </div>
      </nav>
      <section className="landing-hero" aria-labelledby="landing-title">
        <p className="eyebrow">Akademik hayatınız, daha düzenli</p>
        <h1 id="landing-title">Derslerden teslim tarihlerine, tek bir çalışma alanı.</h1>
        <p className="lead">
          Programınızı görün, ödevlerinizi ilerletin ve yaklaşan sınavlara zamanında hazırlanın.
        </p>
        <div className="hero-actions">
          <Link className="button button-large" href="/auth/register">
            Hesap oluştur
          </Link>
          <Link className="button button-secondary button-large" href="/auth/login">
            Hesabıma git
          </Link>
        </div>
      </section>
      <section className="feature-grid" aria-label="Uygulama özellikleri">
        <article className="feature-card">
          <span aria-hidden="true">01</span>
          <h2>Haftanı planla</h2>
          <p>Ders saatlerini ve konumlarını çakışma uyarılarıyla birlikte yönet.</p>
        </article>
        <article className="feature-card">
          <span aria-hidden="true">02</span>
          <h2>İşlerini bitir</h2>
          <p>Ödevleri öncelik, durum ve ilerleme bilgisiyle yakından takip et.</p>
        </article>
        <article className="feature-card">
          <span aria-hidden="true">03</span>
          <h2>Sınava hazırlan</h2>
          <p>Sınav tarihlerini, hedef notunu ve hazırlık düzeyini tek bakışta gör.</p>
        </article>
      </section>
    </main>
  );
}
