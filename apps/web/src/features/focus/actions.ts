"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const refresh = () => {
  revalidatePath("/study-session");
  revalidatePath("/study-history");
  revalidatePath("/dashboard");
};

export async function startStudySessionAction(formData: FormData) {
  await requireAuthenticatedUser();
  const method = String(formData.get("method") ?? "pomodoro_25_5");
  const presets: Record<string, [number, number]> = {
    pomodoro_25_5: [25, 5],
    "40_10": [40, 10],
    "50_10": [50, 10],
  };
  const [focus, rest] = presets[method] ?? [
    Number(formData.get("focus")) || 25,
    Number(formData.get("break")) || 5,
  ];
  const { data, error } = await (
    await createClient()
  ).rpc("start_study_session", {
    p_focus_minutes: focus,
    p_idempotency_key: `web:${crypto.randomUUID()}`,
    p_long_break_minutes: Math.max(rest, 15),
    p_method: method,
    p_planned_cycles: Math.min(24, Math.max(1, Number(formData.get("cycles")) || 1)),
    p_short_break_minutes: rest,
  });
  if (error) throw error;
  refresh();
  redirect(`/study-session/${data.id}`);
}

export async function transitionStudySessionAction(formData: FormData) {
  await requireAuthenticatedUser();
  const sessionId = String(formData.get("session_id"));
  const version = Number(formData.get("version"));
  const operation = String(formData.get("operation"));
  const key = `web:${operation}:${crypto.randomUUID()}`;
  const supabase = await createClient();
  const result =
    operation === "pause"
      ? await supabase.rpc("pause_study_session", {
          p_expected_version: version,
          p_idempotency_key: key,
          p_session_id: sessionId,
        })
      : operation === "resume"
        ? await supabase.rpc("resume_study_session", {
            p_expected_version: version,
            p_idempotency_key: key,
            p_session_id: sessionId,
          })
        : operation === "segment"
          ? await supabase.rpc("complete_study_session_segment", {
              p_expected_version: version,
              p_idempotency_key: key,
              p_session_id: sessionId,
            })
          : operation === "skip"
            ? await supabase.rpc("skip_study_session_break", {
                p_expected_version: version,
                p_idempotency_key: key,
                p_session_id: sessionId,
              })
            : operation === "interrupt"
              ? await supabase.rpc("add_study_session_interruption", {
                  p_expected_version: version,
                  p_idempotency_key: key,
                  p_note: String(formData.get("note") ?? ""),
                  p_session_id: sessionId,
                })
              : operation === "cancel"
                ? await supabase.rpc("cancel_study_session", {
                    p_expected_version: version,
                    p_idempotency_key: key,
                    p_session_id: sessionId,
                  })
                : await supabase.rpc("complete_study_session", {
                    p_expected_version: version,
                    p_focus_rating: Number(formData.get("rating")) || 3,
                    p_idempotency_key: key,
                    p_session_id: sessionId,
                  });
  if (result.error) throw result.error;
  refresh();
}
