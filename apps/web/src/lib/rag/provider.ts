import { createHash } from "node:crypto";

import { z } from "zod";

export const EMBEDDING_DIMENSIONS = 1024;
export const INSUFFICIENT_SOURCE_MESSAGE = "Bu bilgi seçili kaynaklarda bulunamadı.";

export interface EmbeddingProvider {
  readonly mode: "mock" | "live";
  readonly model: string;
  readonly dimensions: number;
  embedDocuments(inputs: string[]): Promise<number[][]>;
  embedQuery(input: string): Promise<number[]>;
}

const normalize = (values: number[]) => {
  const magnitude = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  return values.map((value) => value / (magnitude || 1));
};

export class DeterministicEmbeddingProvider implements EmbeddingProvider {
  public readonly mode = "mock" as const;
  public readonly model = "deterministic-hash-1024";
  public readonly dimensions = EMBEDDING_DIMENSIONS;

  private embed(input: string): number[] {
    const normalized = input.trim().normalize("NFKC");
    if (normalized.length < 2) throw new Error("EMBEDDING_INPUT_TOO_SHORT");
    const values: number[] = [];
    for (let block = 0; values.length < this.dimensions; block += 1) {
      const digest = createHash("sha256").update(`${normalized}:${block}`).digest();
      for (const byte of digest) values.push((byte + 1) / 256);
    }
    return normalize(values.slice(0, this.dimensions));
  }

  public async embedDocuments(inputs: string[]): Promise<number[][]> {
    if (inputs.length === 0 || inputs.length > 100) throw new Error("INVALID_EMBEDDING_BATCH");
    return inputs.map((input) => this.embed(input));
  }

  public async embedQuery(input: string): Promise<number[]> {
    return this.embed(input);
  }
}

export const retrievedChunkSchema = z.object({
  chunk_id: z.string().uuid(),
  document_id: z.string().uuid(),
  document_title: z.string().min(1).max(300),
  page_start: z.number().int().min(1).max(500),
  page_end: z.number().int().min(1).max(500),
  content: z.string().min(1).max(20_000),
  similarity_score: z.number().min(0).max(1),
  keyword_score: z.number().min(0),
  combined_score: z.number().min(0),
});
export type RetrievedChunk = z.infer<typeof retrievedChunkSchema>;

export const groundedAnswerSchema = z.object({
  answer: z.string().min(1).max(12_000),
  answerStatus: z.enum(["answered", "insufficient_sources", "refused", "failed"]),
  citations: z
    .array(
      z.object({
        chunkId: z.string().uuid(),
        pageNumber: z.number().int().min(1).max(500),
      }),
    )
    .max(20),
});
export type GroundedAnswer = z.infer<typeof groundedAnswerSchema>;

export interface GroundedAnswerProvider {
  readonly mode: "mock" | "live";
  readonly model: string;
  answer(question: string, context: RetrievedChunk[]): Promise<unknown>;
}

export class DeterministicGroundedAnswerProvider implements GroundedAnswerProvider {
  public readonly mode = "mock" as const;
  public readonly model = "deterministic-grounded-fixture";

  public constructor(
    private readonly behavior: "normal" | "timeout" | "refused" | "invalid" = "normal",
  ) {}

  public async answer(question: string, context: RetrievedChunk[]): Promise<unknown> {
    if (this.behavior === "timeout") throw new Error("AI_TIMEOUT");
    if (this.behavior === "invalid") return { answer: 12, citations: "invalid" };
    if (this.behavior === "refused") {
      return { answer: "Bu isteğe yanıt veremiyorum.", answerStatus: "refused", citations: [] };
    }
    if (question.trim().length < 2) throw new Error("QUESTION_TOO_SHORT");
    if (context.length === 0) {
      return {
        answer: INSUFFICIENT_SOURCE_MESSAGE,
        answerStatus: "insufficient_sources",
        citations: [],
      };
    }
    const source = context[0]!;
    const excerpt = source.content.replace(/\s+/g, " ").trim().slice(0, 700);
    return {
      answer: `Seçili kaynaklara göre: ${excerpt}`,
      answerStatus: "answered",
      citations: [{ chunkId: source.chunk_id, pageNumber: source.page_start }],
    };
  }
}

export function validateGroundedAnswer(
  output: unknown,
  retrieved: RetrievedChunk[],
): GroundedAnswer {
  const parsed = groundedAnswerSchema.parse(output);
  if (parsed.answerStatus === "answered" && parsed.citations.length === 0) {
    throw new Error("ANSWER_REQUIRES_CITATION");
  }
  if (parsed.answerStatus !== "answered" && parsed.citations.length > 0) {
    throw new Error("NON_ANSWER_CANNOT_HAVE_CITATIONS");
  }
  const byId = new Map(retrieved.map((chunk) => [chunk.chunk_id, chunk]));
  for (const citation of parsed.citations) {
    const source = byId.get(citation.chunkId);
    if (!source) throw new Error("CITATION_NOT_RETRIEVED");
    if (citation.pageNumber < source.page_start || citation.pageNumber > source.page_end) {
      throw new Error("CITATION_PAGE_NOT_IN_CHUNK");
    }
  }
  return parsed;
}

export function vectorLiteral(vector: number[]): string {
  if (vector.length !== EMBEDDING_DIMENSIONS || vector.some((value) => !Number.isFinite(value))) {
    throw new Error("INVALID_EMBEDDING_DIMENSIONS");
  }
  return `[${vector.map((value) => value.toFixed(9)).join(",")}]`;
}
