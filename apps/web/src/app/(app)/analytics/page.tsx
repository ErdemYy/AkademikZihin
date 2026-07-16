import type { Metadata } from "next";
import Link from "next/link";

import { getAnalyticsPage } from "@/features/analytics/queries";
import { type AnalyticsSnapshot, formatMetric, metricLabels } from "@/features/analytics/types";

export const metadata: Metadata = { title: "Analitik" };

const ranges: Array<[AnalyticsSnapshot["range"], string]> = [
  ["today", "Bugün"],
  ["this_week", "Bu hafta"],
  ["last_4_weeks", "Son 4 hafta"],
  ["this_term", "Bu dönem"],
];

export default async function AnalyticsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ range?: string }>;
}) {
  const requested = (await searchParams).range;
  const range = ranges.some(([value]) => value === requested)
    ? (requested as AnalyticsSnapshot["range"])
    : "this_week";
  const { snapshot, courses: courseRows } = await getAnalyticsPage(range);
  const courses = new Map(courseRows.map((course) => [course.id, course]));
  const courseStudy = snapshot.courseMetrics.filter(
    (metric) => metric.metricKey === "course_study_minutes",
  );
  const maxCourseMinutes = Math.max(1, ...courseStudy.map((metric) => metric.value));
  const headlineKeys = [
    "actual_study_minutes",
    "planned_study_minutes",
    "assignment_completion_rate",
    "quiz_accuracy",
    "flashcard_retention_rate",
    "average_focus_score",
    "attendance_risk_count",
    "study_plan_adherence",
  ];
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Deterministik akademik içgörü</p>
          <h1>Analitik</h1>
          <p className="muted">
            {snapshot.periodStart} – {snapshot.periodEnd} · {snapshot.timezone}
          </p>
        </div>
        <div className="form-actions">
          <Link className="button button-secondary" href="/goals">
            Hedefler
          </Link>
          <Link className="button" href="/reports/weekly">
            Haftalık raporlar
          </Link>
        </div>
      </header>
      <form className="filter-bar">
        <label>
          Zaman aralığı
          <select defaultValue={range} name="range">
            {ranges.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="button button-secondary">Göster</button>
      </form>
      <section className="analytics-kpis" aria-label="Akademik metrik özeti">
        {headlineKeys.map((key) => {
          const metric = snapshot.metrics[key] ?? { value: 0, unit: "count" as const };
          const comparison = snapshot.comparison[key];
          const direction = comparison?.direction;
          return (
            <article className="subtle-card" key={key}>
              <p className="overline">{metricLabels[key]}</p>
              <strong className="analytics-value">{formatMetric(metric.value, metric.unit)}</strong>
              {comparison ? (
                <p className="muted">
                  {direction === "increase"
                    ? "↑ Artış"
                    : direction === "decrease"
                      ? "↓ Azalış"
                      : "→ Değişmedi"}
                  {` · önceki dönem ${formatMetric(comparison.previous, metric.unit)}`}
                </p>
              ) : null}
            </article>
          );
        })}
      </section>
      <section className="panel">
        <div className="section-heading">
          <div>
            <p className="overline">Dağılım</p>
            <h2>Ders bazlı çalışma süresi</h2>
          </div>
        </div>
        {courseStudy.length === 0 ? (
          <p className="muted">Bu aralıkta tamamlanmış ders çalışma oturumu yok.</p>
        ) : (
          <>
            <div className="analytics-bars" aria-hidden="true">
              {courseStudy.map((metric) => {
                const course = courses.get(metric.courseId);
                return (
                  <div className="analytics-bar-row" key={metric.courseId}>
                    <span>{course?.code ?? course?.name ?? "Ders"}</span>
                    <progress max={maxCourseMinutes} value={metric.value} />
                    <strong>{metric.value} dk</strong>
                  </div>
                );
              })}
            </div>
            <div className="table-scroll">
              <table>
                <caption>Erişilebilir ders çalışma süresi tablosu</caption>
                <thead>
                  <tr>
                    <th scope="col">Ders</th>
                    <th scope="col">Çalışma süresi</th>
                  </tr>
                </thead>
                <tbody>
                  {courseStudy.map((metric) => {
                    const course = courses.get(metric.courseId);
                    return (
                      <tr key={metric.courseId}>
                        <th scope="row">{course?.name ?? "Ders"}</th>
                        <td>{metric.value} dakika</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
