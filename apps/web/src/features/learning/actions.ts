"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  conceptOutputSchema,
  flashcardOutputSchema,
  generationFingerprint,
  MockLearningProvider,
  quizOutputSchema,
  summaryOutputSchema,
} from "@/lib/ai-learning/provider";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export async function generateLearningAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  await enforceRateLimit({
    failMode: "closed",
    limit: 10,
    scope: "ai.learning.generate",
    userId: user.id,
    windowSeconds: 300,
  });
  const documentId = String(formData.get("document_id"));
  const type = String(formData.get("type")) as "summary" | "concepts" | "quiz" | "flashcards";
  const admin = createAdminClient();
  const { data: chunks, error } = await admin
    .from("document_chunks")
    .select("page_start,page_end,content")
    .eq("document_id", documentId)
    .eq("user_id", user.id)
    .order("chunk_index");
  if (error || !chunks?.length) throw error ?? new Error("DOCUMENT_NOT_READY");
  const sources = chunks.map((x) => ({
    pageStart: x.page_start,
    pageEnd: x.page_end,
    content: x.content,
  }));
  const fingerprint = generationFingerprint(type, sources);
  const { data: jobId, error: jobError } = await (
    await createClient()
  ).rpc("request_ai_generation", {
    p_document_id: documentId,
    p_generation_type: type,
    p_idempotency_key: `${type}:${fingerprint}`,
  });
  if (jobError) throw jobError;
  const provider = new MockLearningProvider();
  const output = await provider.generate(type, sources);
  if (type === "summary") {
    const v = summaryOutputSchema.parse(output);
    await admin.from("document_summaries").upsert(
      {
        document_id: documentId,
        user_id: user.id,
        content: v.content,
        source_pages: v.sourcePages,
        provider_mode: "mock",
      },
      { onConflict: "document_id,summary_type" },
    );
  } else if (type === "concepts") {
    const v = conceptOutputSchema.parse(output);
    await admin.from("concepts").upsert(
      v.map((x) => ({
        document_id: documentId,
        user_id: user.id,
        name: x.name,
        definition: x.definition,
        source_pages: x.sourcePages,
        importance: x.importance,
      })),
      { onConflict: "document_id,name" },
    );
  } else if (type === "quiz") {
    const v = quizOutputSchema.parse(output);
    const { data: q, error: qError } = await admin
      .from("quizzes")
      .insert({
        document_id: documentId,
        user_id: user.id,
        title: v.title,
        quiz_type: "mixed",
        question_count: v.questions.length,
        provider_mode: "mock",
      })
      .select("id")
      .single();
    if (qError) throw qError;
    await admin.from("questions").insert(
      v.questions.map((x, i) => ({
        quiz_id: q.id,
        user_id: user.id,
        position: i + 1,
        question_type: x.type,
        prompt: x.prompt,
        options: x.options ?? null,
        correct_answer: x.correctAnswer,
        explanation: x.explanation,
        source_pages: x.sourcePages,
      })),
    );
  } else {
    const v = flashcardOutputSchema.parse(output);
    await admin.from("flashcards").insert(
      v.map((x) => ({
        document_id: documentId,
        user_id: user.id,
        front: x.front,
        back: x.back,
        source_pages: x.sourcePages,
      })),
    );
  }
  await admin
    .from("ai_generation_jobs")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      provider_mode: "mock",
      model_name: "deterministic-fixture",
    })
    .eq("id", jobId);
  revalidatePath(`/documents/${documentId}/summary`);
  revalidatePath("/quizzes");
  revalidatePath("/flashcards");
}
export async function startQuizAction(formData: FormData) {
  await requireAuthenticatedUser();
  const quizId = String(formData.get("quiz_id"));
  const { data, error } = await (
    await createClient()
  ).rpc("start_quiz_attempt", {
    p_idempotency_key: `web:${crypto.randomUUID()}`,
    p_quiz_id: quizId,
  });
  if (error) throw error;
  redirect(`/quizzes/${quizId}?attempt=${data.id}`);
}
export async function submitQuizAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  await enforceRateLimit({
    failMode: "closed",
    limit: 30,
    scope: "quiz.submit",
    userId: user.id,
    windowSeconds: 300,
  });
  const attemptId = String(formData.get("attempt_id"));
  const quizId = String(formData.get("quiz_id"));
  const answers = Object.fromEntries(
    [...formData.entries()]
      .filter(([k]) => k.startsWith("answer:"))
      .map(([k, v]) => [k.slice(7), String(v)]),
  );
  const { error } = await (
    await createClient()
  ).rpc("submit_quiz_attempt", { p_answers: answers, p_attempt_id: attemptId });
  if (error) throw error;
  revalidatePath(`/quizzes/${quizId}`);
}
export async function reviewFlashcardAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  await enforceRateLimit({
    failMode: "open",
    limit: 120,
    scope: "flashcard.review",
    userId: user.id,
    windowSeconds: 300,
  });
  const { error } = await (
    await createClient()
  ).rpc("review_flashcard", {
    p_expected_version: Number(formData.get("version")),
    p_flashcard_id: String(formData.get("flashcard_id")),
    p_idempotency_key: `web:${crypto.randomUUID()}`,
    p_quality: Number(formData.get("quality")),
  });
  if (error) throw error;
  revalidatePath("/flashcards/review");
}
