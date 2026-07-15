import type { Metadata } from "next";
import Link from "next/link";

import { StudyPreferencesForm } from "@/features/study-plan/components";
import { getStudyPreferences } from "@/features/study-plan/queries";

export const metadata: Metadata = { title: "Çalışma tercihleri" };

export default async function StudyPreferencesPage() {
  const preferences = await getStudyPreferences();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Akıllı zamanlama</p>
          <h1>Çalışma tercihleri</h1>
          <p className="muted">
            Günlük kapasitenizi, çalışma pencerenizi ve mola düzeninizi belirleyin.
          </p>
        </div>
        <Link className="button button-ghost" href="/study-plan">
          Plana dön
        </Link>
      </header>
      <section className="panel">
        <StudyPreferencesForm preferences={preferences} />
      </section>
    </div>
  );
}
