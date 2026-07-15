import { notFound } from "next/navigation";

import { startQuizAction, submitQuizAction } from "@/features/learning/actions";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export default async function QuizPage({
  params,
  searchParams,
}: {
  params: Promise<{ quizId: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  const { quizId } = await params;
  const { attempt } = await searchParams;
  const user = await requireAuthenticatedUser();
  const s = await createClient();
  const { data: quiz } = await s
    .from("quizzes")
    .select("*")
    .eq("id", quizId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!quiz) notFound();
  if (!attempt)
    return (
      <div className="page-stack">
        <header className="page-heading">
          <div>
            <p className="eyebrow">{quiz.quiz_type}</p>
            <h1>{quiz.title}</h1>
          </div>
        </header>
        <form action={startQuizAction}>
          <input type="hidden" name="quiz_id" value={quiz.id} />
          <button className="button">Testi başlat</button>
        </form>
      </div>
    );
  const [{ data: attemptRow }, { data: questions, error }] = await Promise.all([
    s.from("attempts").select("*").eq("id", attempt).eq("user_id", user.id).maybeSingle(),
    s.rpc("get_quiz_questions", { p_attempt_id: attempt, p_quiz_id: quizId }),
  ]);
  if (error || !attemptRow) notFound();
  const items = questions as Array<{
    id: string;
    position: number;
    type: string;
    prompt: string;
    options?: string[];
    sourcePages: number[];
    correctAnswer?: string;
    explanation?: string;
  }>;
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">{attemptRow.status}</p>
          <h1>{quiz.title}</h1>
          {attemptRow.score !== null ? <p>Puan: %{attemptRow.score}</p> : null}
        </div>
      </header>
      <form action={submitQuizAction} className="page-stack">
        <input type="hidden" name="quiz_id" value={quizId} />
        <input type="hidden" name="attempt_id" value={attempt} />
        {items.map((q) => (
          <fieldset className="panel" key={q.id}>
            <legend>
              {q.position}. {q.prompt}
            </legend>
            {q.options?.map((o) => (
              <label key={o}>
                <input
                  disabled={attemptRow.status === "submitted"}
                  type="radio"
                  name={`answer:${q.id}`}
                  value={o}
                />
                {o}
              </label>
            ))}
            {!q.options ? (
              <input disabled={attemptRow.status === "submitted"} name={`answer:${q.id}`} />
            ) : null}
            <p className="muted">Kaynak: s. {q.sourcePages.join(", ")}</p>
            {q.correctAnswer !== undefined ? (
              <p>
                Doğru: {String(q.correctAnswer)} · {q.explanation}
              </p>
            ) : null}
          </fieldset>
        ))}
        {attemptRow.status === "in_progress" ? (
          <button className="button">Yanıtları gönder</button>
        ) : null}
      </form>
    </div>
  );
}
