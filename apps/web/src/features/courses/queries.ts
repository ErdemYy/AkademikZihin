import "server-only";

import { notFound } from "next/navigation";

import { AppError, mapSupabaseError } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { courseIdSchema } from "./schemas";

export async function listCourses(active?: boolean) {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  let query = supabase
    .from("courses")
    .select("*")
    .eq("user_id", user.id)
    .order("is_active", { ascending: false })
    .order("name");
  if (active !== undefined) query = query.eq("is_active", active);
  const { data, error } = await query;
  if (error) throw mapSupabaseError(error);
  return data;
}

export async function getCourse(courseId: string) {
  if (!courseIdSchema.safeParse(courseId).success) notFound();
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("*")
    .eq("id", courseId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) notFound();
  return data;
}

export async function assertCourseOwnership(courseId: string, userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) throw new AppError("NOT_FOUND", "Ders bulunamadı.");
}
