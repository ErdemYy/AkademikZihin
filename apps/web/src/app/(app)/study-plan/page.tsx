import type { Metadata } from "next";
import Link from "next/link";

import {
  approveStudyPlanAction,
  rejectStudyPlanAction,
  updateStudyTaskStatusAction,
} from "@/features/study-plan/actions";
import { StudyPlanGenerator, StudyTaskMoveForm } from "@/features/study-plan/components";
import { getStudyPlanPage } from "@/features/study-plan/queries";

export const metadata: Metadata = { title: "Çalışma planı" };

const dateInput = (date: Date) => date.toISOString().slice(0, 10);

export default async function StudyPlanPage() {
  const now = new Date();
  const end = new Date(now.getTime() + 6 * 86_400_000);
  const { plan, tasks } = await getStudyPlanPage();
  const total = tasks.reduce((sum, task) => sum + task.estimated_minutes, 0);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Akıllı zamanlama</p>
          <h1>Çalışma planı</h1>
          <p className="muted">
            Dersler, teslimler, sınavlar ve takvimdeki meşgul zamanlar birlikte değerlendirilir.
          </p>
        </div>
        <Link className="button button-secondary" href="/study-plan/preferences">
          Çalışma tercihleri
        </Link>
      </header>
      <section className="panel">
        <h2>Plan oluştur veya yeniden üret</h2>
        <StudyPlanGenerator end={dateInput(end)} start={dateInput(now)} />
      </section>
      {!plan ? (
        <section className="panel">
          <h2>Henüz plan yok</h2>
          <p className="muted">Bir dönem seçerek ilk taslağınızı oluşturun.</p>
        </section>
      ) : (
        <>
          <section className="panel">
            <h2>
              {plan.period_start} – {plan.period_end}
            </h2>
            <p className="muted">
              Durum: {plan.status} · Üretici: {plan.generated_by} · Toplam: {total} dakika
            </p>
            {plan.explanation ? <p>{plan.explanation}</p> : null}
            {plan.status === "awaiting_approval" ? (
              <div className="form-actions">
                <form action={approveStudyPlanAction}>
                  <input name="plan_id" type="hidden" value={plan.id} />
                  <button className="button" type="submit">
                    Planı onayla
                  </button>
                </form>
                <form action={rejectStudyPlanAction}>
                  <input name="plan_id" type="hidden" value={plan.id} />
                  <button className="button button-secondary" type="submit">
                    Reddet
                  </button>
                </form>
              </div>
            ) : null}
          </section>
          <section className="panel" aria-label="Haftalık çalışma planı">
            <h2>Haftalık görünüm</h2>
            {tasks.length === 0 ? (
              <p className="muted">Bu dönem için yerleştirilebilir görev bulunamadı.</p>
            ) : null}
            <div className="card-grid">
              {tasks.map((task) => (
                <article className="subtle-card" key={task.id}>
                  <p className="eyebrow">
                    {new Intl.DateTimeFormat("tr-TR", {
                      dateStyle: "full",
                      timeStyle: "short",
                      timeZone: "Europe/Istanbul",
                    }).format(new Date(task.scheduled_start))}
                  </p>
                  <h3>{task.title}</h3>
                  <p className="muted">
                    {task.courses?.name ?? "Genel"} · {task.estimated_minutes} dk · Öncelik{" "}
                    {task.priority_score}
                  </p>
                  <p>
                    Çakışma: <strong>Yok</strong>
                  </p>
                  <div className="form-actions">
                    {task.status !== "completed" ? (
                      <form action={updateStudyTaskStatusAction}>
                        <input name="task_id" type="hidden" value={task.id} />
                        <button className="button button-secondary" name="status" value="completed">
                          Tamamla
                        </button>
                      </form>
                    ) : null}
                    <form action={updateStudyTaskStatusAction}>
                      <input name="task_id" type="hidden" value={task.id} />
                      <button
                        className="button button-ghost"
                        name="status"
                        value="reschedule_requested"
                      >
                        Yeniden planla
                      </button>
                    </form>
                  </div>
                  <details>
                    <summary>Bu bloğu taşı</summary>
                    <StudyTaskMoveForm
                      end={task.scheduled_end}
                      start={task.scheduled_start}
                      taskId={task.id}
                    />
                  </details>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
