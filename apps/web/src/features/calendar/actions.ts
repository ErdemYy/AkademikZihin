"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const entityTypeSchema = z.enum(["assignment", "course_schedule", "exam"]);

export async function retryCalendarEntityAction(formData: FormData): Promise<void> {
  await requireAuthenticatedUser();
  const entityId = z.string().uuid().parse(formData.get("entityId"));
  const entityType = entityTypeSchema.parse(formData.get("entityType"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("retry_calendar_entity", {
    p_entity_id: entityId,
    p_entity_type: entityType,
  });
  if (error) throw error;
  revalidatePath(
    entityType === "assignment" ? "/assignments" : entityType === "exam" ? "/exams" : "/schedule",
  );
  revalidatePath("/settings/integrations");
}
