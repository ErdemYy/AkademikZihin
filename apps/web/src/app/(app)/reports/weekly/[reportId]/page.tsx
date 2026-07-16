import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getWeeklyReport } from "@/features/analytics/queries";
import { formatMetric, metricLabels } from "@/features/analytics/types";

export const metadata: Metadata = { title: "Haftalık rapor detayı" };

export default async function WeeklyReportDetailPage({
  params,
}: {
  readonly params: Promise<{ reportId: string }>;
}) {
  const { reportId } = await params;
  const { report, metrics, courses } = await getWeeklyReport(reportId);
  if (!report) notFound();
  const courseMap = new Map(courses.map((course) => [course.id, course]));
  const overall = metrics.filter((metric) => !metric.course_id && !metric.academic_goal_id);
  const perCourse = metrics.filter(
    (metric) => metric.course_id && metric.metric_key.includes("study_minutes"),
  );
  const goals = metrics.filter((metric) => metric.metric_key === "goal_achievement_rate");
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">
            {report.week_start} – {report.week_end}
          </p>
          <h1>Haftalık akademik rapor</h1>
          <p className="muted">
            {report.timezone} · {report.narrative_provider} / {report.narrative_model}
          </p>
        </div>
      </header>
      <section className="panel">
        <h2>Haftanın yorumu</h2>
        <p>{report.narrative}</p>
      </section>
      <section className="analytics-kpis" aria-label="Haftalık rapor metrikleri">
        {overall.map((metric) => (
          <article className="subtle-card" key={metric.id}>
            <p className="overline">{metricLabels[metric.metric_key] ?? metric.metric_key}</p>
            <strong className="analytics-value">
              {formatMetric(Number(metric.numeric_value), metric.unit)}
            </strong>
            {typeof metric.metadata_json === "object" &&
            metric.metadata_json &&
            "direction" in metric.metadata_json ? (
              <p className="muted">Yön: {String(metric.metadata_json.direction)}</p>
            ) : null}
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>Ders bazlı süreler</h2>
        {perCourse.length ? (
          <div className="table-scroll">
            <table>
              <caption>Ders bazlı haftalık süreler</caption>
              <thead>
                <tr>
                  <th>Ders</th>
                  <th>Metrik</th>
                  <th>Değer</th>
                </tr>
              </thead>
              <tbody>
                {perCourse.map((metric) => (
                  <tr key={metric.id}>
                    <th scope="row">{courseMap.get(metric.course_id!)?.name ?? "Ders"}</th>
                    <td>{metricLabels[metric.metric_key]}</td>
                    <td>{formatMetric(Number(metric.numeric_value), metric.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Ders bazlı veri yok.</p>
        )}
      </section>
      <section className="panel">
        <h2>Hedef ilerlemesi</h2>
        {goals.length ? (
          <ul className="compact-list">
            {goals.map((metric) => (
              <li key={metric.id}>
                <div>
                  <strong>{courseMap.get(metric.course_id ?? "")?.name ?? "Genel hedef"}</strong>
                  <span>{formatMetric(Number(metric.numeric_value), metric.unit)}</span>
                </div>
                <progress
                  aria-label="Hedef ilerlemesi"
                  max={100}
                  value={Number(metric.numeric_value)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Bu haftayla kesişen hedef yok.</p>
        )}
      </section>
    </div>
  );
}
