import Link from "next/link";

import { ForgotPasswordForm } from "@/features/auth/components/auth-forms";

export default function ForgotPasswordPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">Hesap kurtarma</p>
        <h1>Şifrenizi yenileyin</h1>
        <p>Yerel geliştirmede e-posta Mailpit üzerinde görüntülenir; gerçek e-posta gönderilmez.</p>
        <ForgotPasswordForm />
        <Link className="text-link" href="/auth/login">
          Giriş sayfasına dön
        </Link>
      </section>
    </main>
  );
}
