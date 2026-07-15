import Link from "next/link";

import { startStudySessionAction } from "@/features/focus/actions";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export default async function StudySessionStartPage() {
  const user = await requireAuthenticatedUser();
  const { data: active } = await (
    await createClient()
  )
    .from("study_sessions")
    .select("id,status")
    .eq("user_id", user.id)
    .in("status", ["running", "paused"])
    .maybeSingle();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Odak modu</p>
          <h1>Çalışma oturumu</h1>
          <p className="muted">Sayaç cihazda akar; geçişler sunucu zamanıyla güvenle kaydedilir.</p>
        </div>
        <Link className="button button-secondary" href="/study-history">
          Geçmiş
        </Link>
      </header>
      {active ? (
        <section className="panel">
          <h2>Aktif oturum</h2>
          <p>Durum: {active.status}</p>
          <Link className="button" href={`/study-session/${active.id}`}>
            Oturuma dön
          </Link>
        </section>
      ) : (
        <form action={startStudySessionAction} className="panel form-stack">
          <label>
            Yöntem
            <select name="method">
              <option value="pomodoro_25_5">Pomodoro 25/5</option>
              <option value="40_10">40/10</option>
              <option value="50_10">50/10</option>
              <option value="custom">Özel</option>
              <option value="free">Serbest</option>
            </select>
          </label>
          <label>
            Odak dakikası
            <input name="focus" type="number" min="1" max="240" defaultValue="25" />
          </label>
          <label>
            Mola dakikası
            <input name="break" type="number" min="0" max="60" defaultValue="5" />
          </label>
          <label>
            Döngü
            <input name="cycles" type="number" min="1" max="24" defaultValue="4" />
          </label>
          <button className="button">Başlat</button>
        </form>
      )}
    </div>
  );
}
