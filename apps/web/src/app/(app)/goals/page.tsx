import type { Metadata } from "next";

import { cancelAcademicGoalAction, createAcademicGoalAction } from "@/features/analytics/actions";
import { getGoalsPage } from "@/features/analytics/queries";

export const metadata: Metadata = { title: "Akademik hedefler" };

const goalLabels: Record<string, string> = {
  weekly_study_minutes: "Haftalık çalışma dakikası",
  assignment_completion_rate: "Ödev tamamlama oranı",
  quiz_accuracy: "Quiz doğruluğu",
  course_study_minutes: "Ders çalışma dakikası",
  attendance_limit: "Devamsızlık üst sınırı",
};

export default async function GoalsPage() {
  const { goals, courses } = await getGoalsPage();
  const courseMap = new Map(courses.map((course) => [course.id, course]));
  const today = new Date();
  const end = new Date(today.getTime() + 6 * 86_400_000);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Ölçülebilir ilerleme</p>
          <h1>Akademik hedefler</h1>
          <p className="muted">
            Hedefler rapor metrikleriyle karşılaştırılır; AI hesaplamaya katılmaz.
          </p>
        </div>
      </header>
      <section className="panel">
        <h2>Yeni hedef</h2>
        <form action={createAcademicGoalAction} className="form-stack">
          <label>
            Hedef türü
            <select name="goal_type" defaultValue="weekly_study_minutes">
              <option value="weekly_study_minutes">Haftalık çalışma dakikası</option>
              <option value="assignment_completion_rate">Ödev tamamlama oranı</option>
              <option value="quiz_accuracy">Quiz doğruluğu</option>
              <option value="course_study_minutes">Ders çalışma dakikası</option>
              <option value="attendance_limit">Devamsızlık üst sınırı</option>
            </select>
          </label>
          <label>
            Ders (ders hedefi için zorunlu)
            <select name="course_id" defaultValue="">
              <option value="">Genel</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code ?? "Ders"} · {course.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Hedef değer
            <input min="0" name="target_value" required step="0.01" type="number" />
          </label>
          <div className="form-grid">
            <label>
              Başlangıç
              <input
                defaultValue={today.toISOString().slice(0, 10)}
                name="period_start"
                required
                type="date"
              />
            </label>
            <label>
              Bitiş
              <input
                defaultValue={end.toISOString().slice(0, 10)}
                name="period_end"
                required
                type="date"
              />
            </label>
          </div>
          <button className="button">Hedef ekle</button>
        </form>
      </section>
      <section className="card-grid">
        {goals.length ? (
          goals.map((goal) => (
            <article className="subtle-card" key={goal.id}>
              <p className="overline">{goal.status}</p>
              <h2>{goalLabels[goal.goal_type]}</h2>
              <p>
                {goal.target_value} · {goal.period_start} – {goal.period_end}
              </p>
              <p className="muted">
                {goal.course_id ? courseMap.get(goal.course_id)?.name : "Tüm dersler"}
              </p>
              {goal.status !== "cancelled" ? (
                <form action={cancelAcademicGoalAction}>
                  <input name="goal_id" type="hidden" value={goal.id} />
                  <button className="button button-ghost">Hedefi iptal et</button>
                </form>
              ) : null}
            </article>
          ))
        ) : (
          <p className="muted">Henüz hedef eklenmedi.</p>
        )}
      </section>
    </div>
  );
}
