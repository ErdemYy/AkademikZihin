import type { Metadata } from "next";
import Link from "next/link";

import { generateWeeklyReportAction } from "@/features/analytics/actions";
import { getWeeklyReports } from "@/features/analytics/queries";

export const metadata: Metadata = { title: "Haftalık raporlar" };

export default async function WeeklyReportsPage() {
  const reports = await getWeeklyReports();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Akademik geri bildirim</p>
          <h1>Haftalık raporlar</h1>
          <p className="muted">
            Metrikler veritabanında deterministik hesaplanır; anlatı sayıları değiştiremez.
          </p>
        </div>
        <form action={generateWeeklyReportAction}>
          <input
            name="reference_date"
            type="hidden"
            value={new Date().toISOString().slice(0, 10)}
          />
          <button className="button">Bu haftanın raporunu oluştur</button>
        </form>
      </header>
      {reports.length === 0 ? (
        <section className="panel">
          <h2>Henüz rapor yok</h2>
          <p className="muted">İlk haftalık raporunuzu oluşturun.</p>
        </section>
      ) : (
        <section className="card-grid">
          {reports.map((report) => (
            <Link className="subtle-card" href={`/reports/weekly/${report.id}`} key={report.id}>
              <p className="overline">
                {report.week_start} – {report.week_end}
              </p>
              <h2>Haftalık akademik rapor</h2>
              <p className="muted">
                Durum: {report.status} · Anlatı: {report.narrative_provider ?? "—"}
              </p>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
