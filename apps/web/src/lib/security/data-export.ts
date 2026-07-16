import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export async function processDataExportRequest(requestId: string, userId: string) {
  const admin = createAdminClient();
  const { data: claimed, error: claimError } = await admin.rpc("claim_data_export_request", {
    p_request_id: requestId,
    p_verified_user_id: userId,
  });
  if (claimError) throw claimError;
  if (!claimed) return;
  try {
    const [
      profile,
      courses,
      schedules,
      assignments,
      exams,
      preferences,
      studyPlans,
      studyTasks,
      documents,
      emailConnections,
      emailMessages,
      emailExtractions,
      weeklyReports,
    ] = await Promise.all([
      admin
        .from("profiles")
        .select("id,full_name,timezone,locale,created_at,updated_at")
        .eq("id", userId),
      admin.from("courses").select("*").eq("user_id", userId),
      admin.from("course_schedules").select("*").eq("user_id", userId),
      admin.from("assignments").select("*").eq("user_id", userId),
      admin.from("exams").select("*").eq("user_id", userId),
      admin.from("notification_preferences").select("*").eq("user_id", userId),
      admin.from("study_plans").select("*").eq("user_id", userId),
      admin.from("study_tasks").select("*").eq("user_id", userId),
      admin
        .from("documents")
        .select(
          "id,course_id,title,original_filename,mime_type,file_extension,byte_size,sha256,status,page_count,created_at,updated_at",
        )
        .eq("user_id", userId),
      admin
        .from("email_connections")
        .select(
          "id,provider,status,account_email,granted_scopes,last_sync_at,last_successful_sync_at,created_at,updated_at",
        )
        .eq("user_id", userId),
      admin
        .from("email_messages")
        .select(
          "id,connection_id,sender_name,sender_address,subject,received_at,processing_status,classification,created_at",
        )
        .eq("user_id", userId),
      admin
        .from("email_extractions")
        .select(
          "id,email_message_id,extraction_type,confidence,parsed_payload,source_excerpt,status,created_entity_type,created_entity_id,created_at,updated_at",
        )
        .eq("user_id", userId),
      admin.from("weekly_reports").select("*").eq("user_id", userId),
    ]);
    const results = [
      profile,
      courses,
      schedules,
      assignments,
      exams,
      preferences,
      studyPlans,
      studyTasks,
      documents,
      emailConnections,
      emailMessages,
      emailExtractions,
      weeklyReports,
    ];
    const queryError = results.find((result) => result.error)?.error;
    if (queryError) throw queryError;
    const payload = {
      exportedAt: new Date().toISOString(),
      formatVersion: 1,
      userId,
      data: {
        assignments: assignments.data,
        courses: courses.data,
        courseSchedules: schedules.data,
        documents: documents.data,
        emailConnections: emailConnections.data,
        emailExtractions: emailExtractions.data,
        emailMessages: emailMessages.data,
        exams: exams.data,
        notificationPreferences: preferences.data,
        profile: profile.data,
        studyPlans: studyPlans.data,
        studyTasks: studyTasks.data,
        weeklyReports: weeklyReports.data,
      },
    };
    const body = new TextEncoder().encode(JSON.stringify(payload, null, 2));
    const storagePath = `exports/${userId}/${requestId}/akademikzihin-data.json`;
    const { error: uploadError } = await admin.storage
      .from("user-exports")
      .upload(storagePath, body, { contentType: "application/json", upsert: true });
    if (uploadError) throw uploadError;
    const { error: completeError } = await admin.rpc("complete_data_export_request", {
      p_manifest_json: {
        byteSize: body.byteLength,
        formatVersion: 1,
        tables: Object.keys(payload.data),
      },
      p_request_id: requestId,
      p_storage_path: storagePath,
      p_verified_user_id: userId,
    });
    if (completeError) throw completeError;
  } catch (error) {
    await admin
      .from("data_export_requests")
      .update({
        last_error_code: "DATA_EXPORT_PROCESSING_FAILED",
        status: "failed",
      })
      .eq("id", requestId)
      .eq("user_id", userId);
    throw error;
  }
}
