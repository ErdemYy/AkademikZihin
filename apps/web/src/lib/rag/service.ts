import { createHash } from "node:crypto";

import { createAdminClient } from "../supabase/admin";
import {
  DeterministicEmbeddingProvider,
  DeterministicGroundedAnswerProvider,
  type RetrievedChunk,
  retrievedChunkSchema,
  validateGroundedAnswer,
  vectorLiteral,
} from "./provider";

export interface AskSourcesInput {
  userId: string;
  question: string;
  conversationId?: string | undefined;
  courseId?: string | undefined;
  documentIds?: string[] | undefined;
  searchMethod?: "semantic" | "keyword" | "hybrid" | undefined;
}

const embeddingProvider = new DeterministicEmbeddingProvider();
const answerProvider = new DeterministicGroundedAnswerProvider();

const ensureMockAllowed = () => {
  if (process.env.NODE_ENV === "production") throw new Error("MOCK_AI_DISABLED_IN_PRODUCTION");
};

async function ensureDocumentEmbeddings(userId: string, documentIds: string[]) {
  if (documentIds.length === 0) return;
  ensureMockAllowed();
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("embedding_profiles")
    .select("id,dimensions,model")
    .eq("is_active", true)
    .single();
  if (profileError || !profile || profile.dimensions !== embeddingProvider.dimensions) {
    throw profileError ?? new Error("EMBEDDING_PROFILE_MISMATCH");
  }
  for (const documentId of documentIds) {
    const { data: chunks, error } = await admin
      .from("document_chunks")
      .select("id,content,content_hash")
      .eq("user_id", userId)
      .eq("document_id", documentId)
      .order("chunk_index");
    if (error || !chunks?.length) throw error ?? new Error("DOCUMENT_NOT_READY");
    const eligible = chunks.filter((chunk) => chunk.content.trim().length >= 8);
    const { data: existing, error: existingError } = await admin
      .from("document_chunk_embeddings")
      .select("document_chunk_id,content_sha256,status")
      .eq("user_id", userId)
      .eq("document_id", documentId)
      .eq("embedding_profile_id", profile.id);
    if (existingError) throw existingError;
    const current = new Map(existing?.map((item) => [item.document_chunk_id, item]) ?? []);
    const missing = eligible.filter((chunk) => {
      const item = current.get(chunk.id);
      return !item || item.status !== "ready" || item.content_sha256 !== chunk.content_hash;
    });
    if (missing.length === 0) continue;
    const inputHash = createHash("sha256")
      .update(missing.map((chunk) => `${chunk.id}:${chunk.content_hash}`).join("|"))
      .digest("hex");
    const idempotencyKey = `rag:${documentId}:${profile.id}:${inputHash}`;
    const { data: job, error: jobError } = await admin
      .from("embedding_jobs")
      .upsert(
        {
          user_id: userId,
          document_id: documentId,
          embedding_profile_id: profile.id,
          idempotency_key: idempotencyKey,
          batch_size: 32,
        },
        { onConflict: "user_id,idempotency_key", ignoreDuplicates: true },
      )
      .select("id,status")
      .maybeSingle();
    if (jobError) throw jobError;
    const jobId =
      job?.id ??
      (
        await admin
          .from("embedding_jobs")
          .select("id,status")
          .eq("user_id", userId)
          .eq("idempotency_key", idempotencyKey)
          .single()
      ).data?.id;
    if (!jobId) throw new Error("EMBEDDING_JOB_NOT_FOUND");
    const { error: claimError } = await admin.rpc("claim_embedding_job", {
      p_job_id: jobId,
      p_verified_user_id: userId,
      p_worker_id: "web-rag-mock",
    });
    if (claimError && !claimError.message.includes("NOT_CLAIMABLE")) throw claimError;
    for (let offset = 0; offset < missing.length; offset += 32) {
      const batch = missing.slice(offset, offset + 32);
      const vectors = await embeddingProvider.embedDocuments(batch.map((chunk) => chunk.content));
      const { error: completeError } = await admin.rpc("complete_embedding_job", {
        p_job_id: jobId,
        p_verified_user_id: userId,
        p_embeddings: batch.map((chunk, index) => ({
          chunkId: chunk.id,
          embedding: vectors[index],
        })),
      });
      if (completeError) throw completeError;
    }
  }
}

export async function askSources(input: AskSourcesInput) {
  const question = input.question.trim();
  const documentIds = [...new Set(input.documentIds ?? [])].slice(0, 20);
  const searchMethod = input.searchMethod ?? "hybrid";
  if (question.length < 2 || question.length > 2000) throw new Error("INVALID_QUESTION");
  if (!input.userId) throw new Error("VERIFIED_USER_REQUIRED");
  ensureMockAllowed();
  const admin = createAdminClient();
  if (documentIds.length > 0) {
    const { data: owned, error } = await admin
      .from("documents")
      .select("id")
      .eq("user_id", input.userId)
      .eq("status", "ready")
      .in("id", documentIds);
    if (error || owned?.length !== documentIds.length)
      throw error ?? new Error("DOCUMENT_NOT_OWNED");
  }
  await ensureDocumentEmbeddings(input.userId, documentIds);
  let conversationId = input.conversationId;
  if (conversationId) {
    const { data } = await admin
      .from("rag_conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("user_id", input.userId)
      .maybeSingle();
    if (!data) throw new Error("CONVERSATION_NOT_FOUND");
  } else {
    const { data, error } = await admin
      .from("rag_conversations")
      .insert({
        user_id: input.userId,
        course_id: input.courseId || null,
        title: question.slice(0, 120),
      })
      .select("id")
      .single();
    if (error) throw error;
    conversationId = data.id;
  }
  const queryVector = await embeddingProvider.embedQuery(question);
  const started = performance.now();
  const { data: rawResults, error: searchError } = await admin.rpc(
    "search_document_chunks_for_user",
    {
      p_verified_user_id: input.userId,
      p_query_text: question,
      p_query_embedding: vectorLiteral(queryVector),
      p_search_method: searchMethod,
      p_match_count: 8,
      p_similarity_threshold: 0.2,
      ...(documentIds.length ? { p_document_ids: documentIds } : {}),
      ...(input.courseId ? { p_course_id: input.courseId } : {}),
    },
  );
  if (searchError) throw searchError;
  const retrieved: RetrievedChunk[] = (rawResults ?? []).map((result) =>
    retrievedChunkSchema.parse(result),
  );
  const answer = validateGroundedAnswer(
    await answerProvider.answer(question, retrieved),
    retrieved,
  );
  const queryHash = createHash("sha256").update(question).digest("hex");
  const citations = answer.citations.map((citation) => {
    const source = retrieved.find((chunk) => chunk.chunk_id === citation.chunkId)!;
    return {
      chunkId: citation.chunkId,
      pageNumber: citation.pageNumber,
      similarityScore: Math.max(0, Math.min(1, source.similarity_score)),
    };
  });
  const { data: messageId, error: recordError } = await admin.rpc("record_rag_exchange", {
    p_verified_user_id: input.userId,
    p_conversation_id: conversationId,
    p_question: question,
    p_answer: answer.answer,
    p_answer_status: answer.answerStatus,
    p_model: answerProvider.model,
    p_input_token_count: Math.ceil(
      (question.length + retrieved.reduce((n, x) => n + x.content.length, 0)) / 4,
    ),
    p_output_token_count: Math.ceil(answer.answer.length / 4),
    p_query_sha256: queryHash,
    p_search_method: searchMethod,
    p_document_ids: documentIds,
    p_result_chunk_ids: retrieved.map((chunk) => chunk.chunk_id),
    p_duration_ms: Math.min(60_000, Math.max(0, Math.round(performance.now() - started))),
    p_citations: citations,
  });
  if (recordError) throw recordError;
  return {
    conversationId,
    messageId,
    answer: answer.answer,
    answerStatus: answer.answerStatus,
    citations: citations.map((citation) => {
      const source = retrieved.find((chunk) => chunk.chunk_id === citation.chunkId)!;
      return {
        ...citation,
        documentId: source.document_id,
        documentTitle: source.document_title,
        excerpt: source.content.slice(0, 1200),
      };
    }),
  };
}
