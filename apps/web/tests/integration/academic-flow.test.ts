import type { Database } from "@akademikzihin/shared-types";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

type Client = SupabaseClient<Database>;
interface MailpitMessage {
  readonly ID: string;
  readonly To: readonly { readonly Address: string }[];
}
interface MailpitList {
  readonly messages: readonly MailpitMessage[];
}
interface MailpitDetail {
  readonly HTML: string;
  readonly Text: string;
}
const runId = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const emailA = `faz3-a-${runId}@example.invalid`;
const emailB = `faz3-b-${runId}@example.invalid`;
const password = `T3st-${crypto.randomUUID()}-9a`;
let admin: Client;
let clientA: Client;
let clientB: Client;
let userA = "";
let userB = "";
let courseA = "";
let courseB = "";
let assignmentA = "";

describe.sequential("yerel Supabase akademik akışı", () => {
  beforeAll(() => {
    const env = loadLocalSupabaseTestEnvironment();
    admin = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    clientA = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_ANON_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    clientB = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_ANON_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  });

  afterAll(async () => {
    if (userA) await admin.auth.admin.deleteUser(userA);
    if (userB) await admin.auth.admin.deleteUser(userB);
  });

  it("iki yerel test kullanıcısını kaydeder", async () => {
    const [a, b] = await Promise.all([
      clientA.auth.signUp({
        email: emailA,
        password,
        options: { data: { full_name: "Faz Üç A" } },
      }),
      clientB.auth.signUp({
        email: emailB,
        password,
        options: { data: { full_name: "Faz Üç B" } },
      }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    userA = a.data.user!.id;
    userB = b.data.user!.id;
    // Local GoTrue and PostgREST container clocks can differ by one second at token issuance.
    await new Promise((resolve) => setTimeout(resolve, 3_100));
  });

  it("auth trigger profil ve bildirim tercihi oluşturur", async () => {
    const [profile, preferences] = await Promise.all([
      clientA.from("profiles").select("full_name").single(),
      clientA.from("notification_preferences").select("email_enabled").single(),
    ]);
    expect(profile.error).toBeNull();
    expect(preferences.error).toBeNull();
    expect(profile.data?.full_name).toBe("Faz Üç A");
    expect(preferences.data?.email_enabled).toBe(true);
  });

  it("çıkış ve tekrar giriş yapar", async () => {
    expect((await clientA.auth.signOut()).error).toBeNull();
    expect((await clientA.auth.signInWithPassword({ email: emailA, password })).data.user?.id).toBe(
      userA,
    );
  });

  it("ders oluşturur ve günceller", async () => {
    const created = await clientA
      .from("courses")
      .insert({ color: "#3659d9", name: "Integration Dersi", user_id: userA })
      .select("id")
      .single();
    expect(created.error).toBeNull();
    courseA = created.data!.id;
    expect(
      (
        await clientA
          .from("courses")
          .update({ instructor: "Test Öğretim Elemanı" })
          .eq("id", courseA)
          .select("instructor")
          .single()
      ).data?.instructor,
    ).toBe("Test Öğretim Elemanı");
  });

  it("program kaydı oluşturur", async () => {
    const result = await clientA.from("course_schedules").insert({
      course_id: courseA,
      day_of_week: 1,
      end_time: "11:00",
      start_date: "2026-07-01",
      start_time: "10:00",
      user_id: userA,
    });
    expect(result.error).toBeNull();
  });

  it("ödevi tamamlar ve yeniden açınca trigger alanını temizler", async () => {
    const created = await clientA
      .from("assignments")
      .insert({
        course_id: courseA,
        status: "in_progress",
        title: "Integration Ödevi",
        user_id: userA,
      })
      .select("id")
      .single();
    assignmentA = created.data!.id;
    const completed = await clientA
      .from("assignments")
      .update({ status: "completed" })
      .eq("id", assignmentA)
      .select("completed_at")
      .single();
    expect(completed.data?.completed_at).not.toBeNull();
    const reopened = await clientA
      .from("assignments")
      .update({ status: "in_progress" })
      .eq("id", assignmentA)
      .select("completed_at")
      .single();
    expect(reopened.data?.completed_at).toBeNull();
  });

  it("sınav oluşturur", async () => {
    const result = await clientA.from("exams").insert({
      course_id: courseA,
      exam_at: "2026-12-01T09:00:00Z",
      exam_type: "final",
      title: "Integration Finali",
      user_id: userA,
    });
    expect(result.error).toBeNull();
  });

  it("bildirim tercihini günceller", async () => {
    const result = await clientA
      .from("notification_preferences")
      .update({ push_enabled: false })
      .eq("user_id", userA)
      .select("push_enabled")
      .single();
    expect(result.data?.push_enabled).toBe(false);
  });

  it("yerel Mailpit bağlantısıyla şifreyi sıfırlar", async () => {
    expect(
      (
        await clientA.auth.resetPasswordForEmail(emailA, {
          redirectTo: "http://localhost:3000/auth/callback?next=/auth/reset-password",
        })
      ).error,
    ).toBeNull();
    const response = await fetch("http://127.0.0.1:54324/api/v1/messages");
    expect(response.ok).toBe(true);
    const mailbox = (await response.json()) as MailpitList;
    const message = mailbox.messages.find((item) =>
      item.To.some((recipient) => recipient.Address === emailA),
    );
    expect(message).toBeDefined();
    const detailResponse = await fetch(`http://127.0.0.1:54324/api/v1/message/${message!.ID}`);
    const detail = (await detailResponse.json()) as MailpitDetail;
    const link = /https?:\/\/[^"'<>\s]+\/auth\/v1\/verify\?[^"'<>\s]+/
      .exec(`${detail.HTML}\n${detail.Text}`)?.[0]
      ?.replaceAll("&amp;", "&");
    expect(link).toBeDefined();
    const verified = await fetch(link!, { redirect: "manual" });
    const location = verified.headers.get("location");
    expect(location).not.toBeNull();
    const recovery = new URL(location!);
    const tokens = new URLSearchParams(recovery.hash.slice(1));
    const accessToken = tokens.get("access_token");
    const refreshToken = tokens.get("refresh_token");
    expect(accessToken).not.toBeNull();
    expect(refreshToken).not.toBeNull();
    expect(
      (await clientA.auth.setSession({ access_token: accessToken!, refresh_token: refreshToken! }))
        .error,
    ).toBeNull();
    const changedPassword = `Changed-${crypto.randomUUID()}-8c`;
    expect((await clientA.auth.updateUser({ password: changedPassword })).error).toBeNull();
    await clientA.auth.signOut();
    expect(
      (await clientA.auth.signInWithPassword({ email: emailA, password: changedPassword })).data
        .user?.id,
    ).toBe(userA);
  });

  it("RLS kullanıcılar arası okumayı ve course bağlamayı engeller", async () => {
    const own = await clientB
      .from("courses")
      .insert({ name: "B Dersi", user_id: userB })
      .select("id")
      .single();
    courseB = own.data!.id;
    expect((await clientB.from("courses").select("id").eq("id", courseA)).data).toEqual([]);
    const crossLink = await clientA
      .from("assignments")
      .insert({ course_id: courseB, title: "Yasak bağ", user_id: userA });
    expect(crossLink.error).not.toBeNull();
  });
});
