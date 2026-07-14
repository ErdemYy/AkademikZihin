import { UpdatePasswordForm } from "@/features/auth/components/auth-forms";

export default function ResetPasswordPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">Yeni şifre</p>
        <h1>Hesabınızı yeniden güvene alın</h1>
        <p>Bağlantınız geçerliyse yeni şifrenizi belirleyebilirsiniz.</p>
        <UpdatePasswordForm />
      </section>
    </main>
  );
}
