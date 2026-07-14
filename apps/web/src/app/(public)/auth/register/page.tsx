import Link from "next/link";

import { RegisterForm } from "@/features/auth/components/auth-forms";

export default function RegisterPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <Link className="brand" href="/">
          AkademikZihin
        </Link>
        <p className="eyebrow">Başlangıç</p>
        <h1>Akademik alanınızı oluşturun</h1>
        <p>Verileriniz hesabınıza ait kalır ve RLS ile diğer kullanıcılardan ayrılır.</p>
        <RegisterForm />
        <p>
          Zaten hesabınız var mı?{" "}
          <Link className="text-link" href="/auth/login">
            Giriş yapın
          </Link>
        </p>
      </section>
    </main>
  );
}
