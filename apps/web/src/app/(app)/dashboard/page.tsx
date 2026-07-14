import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState, StatusBadge } from "@/components/ui/states";
import { getDashboardData } from "@/features/dashboard/queries";
import { daysUntil, formatDateTime } from "@/lib/date-time";
import { ASSIGNMENT_STATUS_LABELS, DAY_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Genel bakış" };

export default async function DashboardPage() {
  const data = await getDashboardData();
  const firstName = data.fullName.split(" ")[0];
  const todayIndex = data.scheduleItems[0]?.day_of_week;
  return (
    <div className="page-stack">
      <header className="dashboard-hero">
        <div>
          <p className="eyebrow">Bugünün odağı</p>
          <h1>Merhaba, {firstName}.</h1>
          <p className="lead">Akademik gündeminizin kısa özeti burada.</p>
        </div>
        <div className="metric">
          <strong>{data.courseCount}</strong>
          <span>etkin ders</span>
        </div>
      </header>
      <div className="dashboard-grid">
        <section className="panel dashboard-span">
          <div className="section-heading">
            <div>
              <p className="overline">
                {todayIndex === undefined ? "Bugün" : DAY_LABELS[todayIndex]}
              </p>
              <h2>Bugünün programı</h2>
            </div>
            <Link href="/schedule">Tüm program</Link>
          </div>
          {data.scheduleItems.length === 0 ? (
            <EmptyState description="Bugün için kayıtlı bir ders görünmüyor." title="Program boş" />
          ) : (
            <ol className="timeline">
              {data.scheduleItems.map((item) => (
                <li key={item.id}>
                  <time>{item.start_time.slice(0, 5)}</time>
                  <div>
                    <strong>{item.courses?.name}</strong>
                    <span>{item.location ?? "Konum belirtilmedi"}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>Yaklaşan ödevler</h2>
            <Link href="/assignments">Tümü</Link>
          </div>
          {data.assignmentItems.length === 0 ? (
            <EmptyState description="Açık ödeviniz yok." title="Her şey tamam" />
          ) : (
            <ul className="compact-list">
              {data.assignmentItems.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{formatDateTime(item.due_at, data.timeZone)}</span>
                  </div>
                  <StatusBadge tone="neutral">{ASSIGNMENT_STATUS_LABELS[item.status]}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>Yaklaşan sınavlar</h2>
            <Link href="/exams">Tümü</Link>
          </div>
          {data.examItems.length === 0 ? (
            <EmptyState description="Yaklaşan sınavınız yok." title="Takvim açık" />
          ) : (
            <ul className="compact-list">
              {data.examItems.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <span>
                      {item.courses?.name} · {formatDateTime(item.exam_at, data.timeZone)}
                    </span>
                  </div>
                  <StatusBadge tone="neutral">{daysUntil(item.exam_at)} gün</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
