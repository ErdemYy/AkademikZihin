import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export async function getEmailOverview() {
  const supabase = await createClient();
  const [{ data: connections }, { data: messages }, { data: extractions }] = await Promise.all([
    supabase
      .from("email_connections")
      .select("id,provider,status,account_email,last_successful_sync_at,last_error_code")
      .order("created_at", { ascending: false }),
    supabase
      .from("email_messages")
      .select("id,sender_name,sender_address,subject,received_at,safe_excerpt,classification")
      .order("received_at", { ascending: false })
      .limit(50),
    supabase
      .from("email_extractions")
      .select("id,email_message_id,extraction_type,status,confidence,source_excerpt,created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  return {
    connections: connections ?? [],
    extractions: extractions ?? [],
    messages: messages ?? [],
  };
}

export async function getEmailExtraction(id: string) {
  const supabase = await createClient();
  const [{ data: extraction, error }, { data: courses }] = await Promise.all([
    supabase
      .from("email_extractions")
      .select(
        "id,email_message_id,extraction_type,status,confidence,parsed_payload,source_excerpt,created_entity_type,created_entity_id,expires_at,email_messages(subject,sender_name,sender_address,received_at,safe_excerpt)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("courses").select("id,name,code").eq("is_active", true).order("name"),
  ]);
  if (error) throw error;
  if (!extraction) notFound();
  return { courses: courses ?? [], extraction };
}
