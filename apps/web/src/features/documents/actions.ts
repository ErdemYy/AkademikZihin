"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { chunkPages, DocumentExtractor, validateDocument } from "@/lib/documents/extractor";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
export async function uploadDocumentAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("DOCUMENT_REQUIRED");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const valid = validateDocument({ name: file.name, mime: file.type, bytes });
  const id = crypto.randomUUID();
  const path = `${user.id}/${id}/${valid.safeName}`;
  const admin = createAdminClient();
  const up = await admin.storage
    .from("academic-documents")
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (up.error) throw up.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_own_document", {
    p_course_id: (String(formData.get("course_id") || "") || null) as unknown as string,
    p_extension: valid.extension,
    p_filename: valid.safeName,
    p_id: id,
    p_mime: file.type,
    p_path: path,
    p_sha256: valid.sha256,
    p_size: bytes.byteLength,
    p_title: String(formData.get("title") || file.name),
  });
  if (error) {
    await admin.storage.from("academic-documents").remove([path]);
    throw error;
  }
  try {
    const pages = new DocumentExtractor().extract({ extension: valid.extension, bytes });
    const chunks = chunkPages(pages);
    await admin.from("document_pages").insert(
      pages.map((p) => ({
        document_id: id,
        user_id: user.id,
        page_number: p.pageNumber,
        content: p.content,
        char_count: p.content.length,
        extraction_method: p.method,
      })),
    );
    await admin.from("document_chunks").insert(
      chunks.map((c, index) => ({
        document_id: id,
        user_id: user.id,
        page_start: c.pageStart,
        page_end: c.pageEnd,
        chunk_index: index,
        content: c.content,
        token_estimate: c.tokenEstimate,
        content_hash: c.hash,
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
  } catch {
    await admin
      .from("documents")
      .update({ status: "failed", error_code: "EXTRACTION_FAILED" })
      .eq("id", id);
  }
  revalidatePath("/documents");
  redirect(`/documents/${id}`);
}
export async function retryDocumentAction(formData: FormData) {
  await requireAuthenticatedUser();
  const id = String(formData.get("document_id"));
  const { error } = await (await createClient()).rpc("retry_own_document", { p_document_id: id });
  if (error) throw error;
  revalidatePath(`/documents/${id}`);
}
export async function deleteDocumentAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const id = String(formData.get("document_id"));
  const admin = createAdminClient();
  const { data: document } = await admin
    .from("documents")
    .select("storage_path")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!document) throw new Error("DOCUMENT_NOT_FOUND");
  const { error: storageError } = await admin.storage
    .from("academic-documents")
    .remove([document.storage_path]);
  if (storageError) throw storageError;
  const { error } = await (await createClient()).rpc("delete_own_document", { p_document_id: id });
  if (error) throw error;
  revalidatePath("/documents");
  redirect("/documents");
}
