"use server";

import { redirect } from "next/navigation";

import { askSources } from "@/lib/rag/service";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";

export async function askSourcesAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const documentIds = formData.getAll("document_id").map(String).filter(Boolean);
  const result = await askSources({
    userId: user.id,
    question: String(formData.get("question") ?? ""),
    conversationId: String(formData.get("conversation_id") ?? "") || undefined,
    courseId: String(formData.get("course_id") ?? "") || undefined,
    documentIds,
    searchMethod: (String(formData.get("search_method") ?? "hybrid") || "hybrid") as
      "semantic" | "keyword" | "hybrid",
  });
  redirect(`/rag/conversations/${result.conversationId}`);
}
