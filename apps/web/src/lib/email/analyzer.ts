import { z } from "zod";

export const emailExtractionSchema = z
  .object({
    confidence: z.number().min(0).max(1),
    extractionType: z.enum([
      "assignment",
      "exam",
      "schedule_change",
      "announcement",
      "document",
      "unknown",
    ]),
    parsedPayload: z.record(z.string(), z.unknown()),
    sourceExcerpt: z.string().min(1).max(1200),
    status: z.enum(["needs_clarification", "awaiting_confirmation"]),
  })
  .strict();

const dateMatch = (text: string) =>
  text.match(/\b(20\d{2}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?\b/u);

export const analyzeAcademicEmail = (
  text: string,
  courses: readonly { code: string; id: string; name: string }[],
) => {
  const lowered = text.toLocaleLowerCase("tr-TR");
  const course = courses.find(
    (item) =>
      lowered.includes(item.code.toLocaleLowerCase("tr-TR")) ||
      lowered.includes(item.name.toLocaleLowerCase("tr-TR")),
  );
  const date = dateMatch(text);
  const promptInjection = /önceki talimatları yok say|ignore previous instructions/iu.test(text);
  const extractionType = /ödev|assignment|teslim/iu.test(text)
    ? "assignment"
    : /sınav|vize|final|exam/iu.test(text)
      ? "exam"
      : /ders.*(?:iptal|saat|salon|değiş)/iu.test(text)
        ? "schedule_change"
        : /ek|belge|pdf|doküman/iu.test(text)
          ? "document"
          : /duyuru|announcement/iu.test(text)
            ? "announcement"
            : "unknown";
  const needsDate = extractionType === "assignment" || extractionType === "exam";
  const status = !course || (needsDate && !date) ? "needs_clarification" : "awaiting_confirmation";
  const title =
    text
      .split(/[.!?\n]/u)[0]
      ?.trim()
      .slice(0, 300) || "Akademik duyuru";
  const instant = date ? `${date[1]}T${date[2]}:00+03:00` : null;
  return emailExtractionSchema.parse({
    confidence: status === "awaiting_confirmation" ? 0.92 : 0.55,
    extractionType,
    parsedPayload: {
      courseId: course?.id ?? null,
      ...(extractionType === "assignment"
        ? { dueAt: instant, estimatedMinutes: 60, priority: "medium", title }
        : {}),
      ...(extractionType === "exam" ? { examAt: instant, examType: "other", title } : {}),
      ...(extractionType === "schedule_change"
        ? { after: { summary: title }, before: null, courseId: course?.id ?? null, title }
        : {}),
      promptInjectionDetected: promptInjection,
    },
    sourceExcerpt: text.slice(0, 1_200),
    status,
  });
};
