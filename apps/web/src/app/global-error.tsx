"use client";

export default function GlobalError({ reset }: { readonly reset: () => void }) {
  return (
    <html lang="tr">
      <body>
        <main className="state-page" id="main-content">
          <p className="eyebrow">Beklenmeyen hata</p>
          <h1>Bir şeyler yolunda gitmedi.</h1>
          <p className="muted">Lütfen yeniden deneyin. Sorun sürerse daha sonra tekrar gelin.</p>
          <button className="button" onClick={reset} type="button">
            Yeniden dene
          </button>
        </main>
      </body>
    </html>
  );
}
