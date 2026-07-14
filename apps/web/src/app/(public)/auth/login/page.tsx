import Link from "next/link";

import { LoginForm } from "@/features/auth/components/auth-forms";
import { safeInternalPath } from "@/lib/safe-redirect";

export default async function LoginPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ error?: string; next?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const notice =
    params.notice === "password-updated"
      ? "Şifreniz güncellendi. Yeni şifrenizle giriş yapın."
      : params.notice === "signed-out"
        ? "Oturumunuz güvenli biçimde kapatıldı."
        : "";
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <Link className="brand" href="/">
          AkademikZihin
        </Link>
        <p className="eyebrow">Tekrar hoş geldiniz</p>
        <h1>Akademik düzeninize devam edin</h1>
        <p>Derslerinize, ödevlerinize ve sınav planınıza güvenli oturumla erişin.</p>
        {notice ? (
          <p className="form-message form-message-success" role="status">
            {notice}
          </p>
        ) : null}
        {params.error ? (
          <p className="form-message form-message-error" role="alert">
            Bağlantı doğrulanamadı. Lütfen tekrar deneyin.
          </p>
        ) : null}
        <LoginForm next={safeInternalPath(params.next ?? null)} />
        <p>
          Hesabınız yok mu?{" "}
          <Link className="text-link" href="/auth/register">
            Hesap oluşturun
          </Link>
        </p>
      </section>
    </main>
  );
}
