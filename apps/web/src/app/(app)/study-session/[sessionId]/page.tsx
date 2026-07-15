import { notFound } from "next/navigation";

import { transitionStudySessionAction } from "@/features/focus/actions";
import { ServerTimer } from "@/features/focus/timer";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export default async function StudySessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const [{ data: session }, { data: segments }] = await Promise.all([
    supabase
      .from("study_sessions")
      .select("*")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("study_session_segments")
      .select("*")
      .eq("session_id", sessionId)
      .order("sequence_no"),
  ]);
  if (!session) notFound();
  const segment = segments?.find((item) => item.status === "running" || item.status === "paused");
  const terminal = ["completed", "cancelled", "abandoned"].includes(session.status);
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">{session.method}</p>
          <h1>{segment?.segment_type === "focus" ? "Odak" : "Mola"}</h1>
        </div>
      </header>
      <section className="panel">
        <p className="timer">
          <ServerTimer
            initialSeconds={segment?.actual_seconds ?? 0}
            running={session.status === "running"}
            startedAt={segment?.started_at ?? session.started_at}
          />
        </p>
        <p>
          Döngü {session.completed_cycles}/{session.planned_cycles} · Kesinti{" "}
          {session.interruption_count} · Sürüm {session.version}
        </p>
        {!terminal ? (
          <form action={transitionStudySessionAction} className="form-actions">
            <input type="hidden" name="session_id" value={session.id} />
            <input type="hidden" name="version" value={session.version} />
            {session.status === "running" ? (
              <button className="button" name="operation" value="pause">
                Duraklat
              </button>
            ) : (
              <button className="button" name="operation" value="resume">
                Sürdür
              </button>
            )}
            <button className="button button-secondary" name="operation" value="segment">
              Bölümü bitir
            </button>
            {segment?.segment_type !== "focus" ? (
              <button className="button button-secondary" name="operation" value="skip">
                Molayı geç
              </button>
            ) : null}
            <button className="button button-ghost" name="operation" value="interrupt">
              Kesinti ekle
            </button>
            <button className="button button-ghost" name="operation" value="complete">
              Oturumu bitir
            </button>
            <button className="button button-ghost" name="operation" value="cancel">
              İptal
            </button>
          </form>
        ) : (
          <p>Oturum {session.status}.</p>
        )}
      </section>
      <section className="panel">
        <h2>Bölümler</h2>
        {segments?.map((item) => (
          <p key={item.id}>
            #{item.sequence_no} {item.segment_type} · {item.status} · {item.actual_seconds} sn
          </p>
        ))}
      </section>
    </div>
  );
}
