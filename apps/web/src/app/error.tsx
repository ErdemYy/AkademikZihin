"use client";

interface GlobalErrorProps {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export default function GlobalError({ reset }: GlobalErrorProps) {
  return (
    <main className="state-page" role="alert">
      <p className="eyebrow">Beklenmeyen durum</p>
      <h1>Sayfa yüklenemedi</h1>
      <p>Tekrar deneyebilir veya geliştirme kayıtlarını kontrol edebilirsiniz.</p>
      <button className="retry-button" type="button" onClick={reset}>
        Tekrar dene
      </button>
    </main>
  );
}
