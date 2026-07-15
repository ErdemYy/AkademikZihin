import { createHash } from "node:crypto";

import { z } from "zod";
const sourcePages = z.array(z.number().int().min(1).max(500)).min(1).max(500);
export const summaryOutputSchema = z.object({ content: z.string().min(1).max(50000), sourcePages });
export const conceptOutputSchema = z
  .array(
    z.object({
      name: z.string().min(1).max(200),
      definition: z.string().min(1).max(4000),
      sourcePages,
      importance: z.number().int().min(1).max(5),
    }),
  )
  .max(200);
export const quizOutputSchema = z.object({
  title: z.string().min(1).max(300),
  questions: z
    .array(
      z.object({
        type: z.enum(["multiple_choice", "true_false", "short_answer"]),
        prompt: z.string().min(1).max(2000),
        options: z.array(z.string().max(500)).min(2).max(6).optional(),
        correctAnswer: z.union([z.string(), z.boolean()]),
        explanation: z.string().min(1).max(4000),
        sourcePages,
      }),
    )
    .min(1)
    .max(100),
});
export const flashcardOutputSchema = z
  .array(
    z.object({
      front: z.string().min(1).max(4000),
      back: z.string().min(1).max(8000),
      sourcePages,
    }),
  )
  .max(500);
export type LearningSource = { pageStart: number; pageEnd: number; content: string };
export interface LearningProvider {
  readonly mode: "mock" | "openai" | "fallback";
  generate(
    type: "summary" | "concepts" | "quiz" | "flashcards",
    sources: LearningSource[],
  ): Promise<unknown>;
}
export class MockLearningProvider implements LearningProvider {
  readonly mode = "mock" as const;
  async generate(type: "summary" | "concepts" | "quiz" | "flashcards", sources: LearningSource[]) {
    if (!sources.length) throw new Error("SOURCE_REQUIRED");
    const p = [
      ...new Set(
        sources.flatMap((x) =>
          Array.from({ length: x.pageEnd - x.pageStart + 1 }, (_, i) => x.pageStart + i),
        ),
      ),
    ];
    const text =
      sources
        .map((x) => x.content)
        .join(" ")
        .slice(0, 1000) || "Kaynak içerik";
    if (type === "summary")
      return summaryOutputSchema.parse({ content: `Mock özet: ${text}`, sourcePages: p });
    if (type === "concepts")
      return conceptOutputSchema.parse([
        { name: "Temel kavram", definition: text.slice(0, 300), sourcePages: p, importance: 3 },
      ]);
    if (type === "quiz")
      return quizOutputSchema.parse({
        title: "Kaynak testi",
        questions: [
          {
            type: "multiple_choice",
            prompt: "Kaynağın ana konusu nedir?",
            options: ["Temel kavram", "İlgisiz"],
            correctAnswer: "Temel kavram",
            explanation: "Yanıt kaynak parçadan türetildi.",
            sourcePages: p,
          },
        ],
      });
    return flashcardOutputSchema.parse([
      { front: "Ana kavram?", back: text.slice(0, 500), sourcePages: p },
    ]);
  }
}
export function generationFingerprint(type: string, sources: LearningSource[]) {
  return createHash("sha256").update(JSON.stringify({ type, sources })).digest("hex");
}
