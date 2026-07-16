import { NextResponse } from "next/server";

import { chunkPages, DocumentExtractor, validateDocument } from "@/lib/documents/extractor";
import { recordSecurityEvent } from "@/lib/security/events";
import { enforceRateLimit, RateLimitError } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const admin = createAdminClient();
  let path: string | undefined;
  try {
    const authorization = request.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) throw new Error("AUTH_REQUIRED");
    const { data: auth, error: authError } = await admin.auth.getUser(
      authorization.slice("Bearer ".length),
    );
    if (authError || !auth.user) throw new Error("AUTH_REQUIRED");
    await enforceRateLimit({
      failMode: "closed",
      limit: 10,
      request,
      scope: "documents.upload",
      userId: auth.user.id,
      windowSeconds: 300,
    });
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("DOCUMENT_REQUIRED");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const valid = validateDocument({ name: file.name, mime: file.type, bytes });
    const id = crypto.randomUUID();
    path = `${auth.user.id}/${id}/${valid.safeName}`;
    const { error: uploadError } = await admin.storage
      .from("academic-documents")
      .upload(path, bytes, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { error: documentError } = await admin.from("documents").insert({
      id,
      user_id: auth.user.id,
      course_id: String(form.get("course_id") ?? "") || null,
      title: String(form.get("title") ?? file.name).slice(0, 300),
      original_filename: valid.safeName,
      storage_path: path,
      mime_type: file.type,
      file_extension: valid.extension,
      byte_size: bytes.byteLength,
      sha256: valid.sha256,
      status: "queued",
    });
    if (documentError) throw documentError;
    await admin.from("document_processing_jobs").insert({
      document_id: id,
      user_id: auth.user.id,
      idempotency_key: `extract:${id}`,
    });
    const pages = new DocumentExtractor().extract({ extension: valid.extension, bytes });
    const chunks = chunkPages(pages);
    await admin.from("document_pages").insert(
      pages.map((page) => ({
        document_id: id,
        user_id: auth.user.id,
        page_number: page.pageNumber,
        content: page.content,
        char_count: page.content.length,
        extraction_method: page.method,
      })),
    );
    await admin.from("document_chunks").insert(
      chunks.map((chunk, index) => ({
        document_id: id,
        user_id: auth.user.id,
        page_start: chunk.pageStart,
        page_end: chunk.pageEnd,
        chunk_index: index,
        content: chunk.content,
        token_estimate: chunk.tokenEstimate,
        content_hash: chunk.hash,
      })),
    );
    await admin
      .from("documents")
      .update({
        status: "ready",
        page_count: pages.length,
        processed_at: new Date().toISOString(),
        metadata: { providerMode: "mock" },
      })
      .eq("id", id);
    await admin
      .from("document_processing_jobs")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("document_id", id);
    return NextResponse.json({ documentId: id, status: "ready" }, { status: 201 });
  } catch (error) {
    if (path) await admin.storage.from("academic-documents").remove([path]);
    if (error instanceof RateLimitError)
      return NextResponse.json(
        { error: "RATE_LIMIT_EXCEEDED" },
        { headers: { "Retry-After": String(error.retryAfterSeconds) }, status: 429 },
      );
    await recordSecurityEvent({
      eventType: "suspicious_file_upload",
      metadata: { outcome: "rejected" },
      request,
      severity: "warning",
      source: "documents-api",
    }).catch(() => undefined);
    return NextResponse.json({ error: "DOCUMENT_UPLOAD_REJECTED" }, { status: 400 });
  }
}
