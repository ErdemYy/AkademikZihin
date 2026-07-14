"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  type ActionState,
  errorState,
  successState,
  validationErrorState,
} from "@/lib/action-state";
import { requiredText } from "@/lib/form-data";
import { safeInternalPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

import { forgotPasswordSchema, loginSchema, registerSchema, updatePasswordSchema } from "./schemas";

const authMessage = (code: string | undefined): string => {
  switch (code) {
    case "email_exists":
    case "user_already_exists":
      return "Bu e-posta adresiyle bir hesap zaten var.";
    case "invalid_credentials":
      return "E-posta veya şifre hatalı.";
    case "over_email_send_rate_limit":
      return "Çok sık e-posta istendi. Lütfen kısa süre sonra tekrar deneyin.";
    case "same_password":
      return "Yeni şifre önceki şifreden farklı olmalıdır.";
    case "weak_password":
      return "Şifre güvenlik koşullarını karşılamıyor.";
    default:
      return "Kimlik doğrulama işlemi tamamlanamadı.";
  }
};

export const signInAction = async (
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const parsed = loginSchema.safeParse({
    email: requiredText(formData.get("email")),
    password: requiredText(formData.get("password")),
  });
  if (!parsed.success) return validationErrorState(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return errorState(authMessage(error.code));

  revalidatePath("/", "layout");
  redirect(safeInternalPath(requiredText(formData.get("next"))));
};

export const signUpAction = async (
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const parsed = registerSchema.safeParse({
    email: requiredText(formData.get("email")),
    fullName: requiredText(formData.get("fullName")),
    password: requiredText(formData.get("password")),
    passwordConfirmation: requiredText(formData.get("passwordConfirmation")),
    termsAccepted: formData.get("termsAccepted") === "on",
  });
  if (!parsed.success) return validationErrorState(parsed.error);

  const supabase = await createClient();
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${appUrl}/auth/confirm`,
    },
    password: parsed.data.password,
  });
  if (error) return errorState(authMessage(error.code));

  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }

  return successState("Hesabınız oluşturuldu. E-postanızdaki doğrulama bağlantısını açın.");
};

export const requestPasswordResetAction = async (
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const parsed = forgotPasswordSchema.safeParse({ email: requiredText(formData.get("email")) });
  if (!parsed.success) return validationErrorState(parsed.error);

  const supabase = await createClient();
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl}/auth/callback?next=/auth/reset-password`,
  });
  if (error) return errorState(authMessage(error.code));

  return successState(
    "Bu adresle bir hesap varsa şifre yenileme bağlantısı gönderildi. Yerelde Mailpit'i kontrol edin.",
  );
};

export const updatePasswordAction = async (
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const parsed = updatePasswordSchema.safeParse({
    password: requiredText(formData.get("password")),
    passwordConfirmation: requiredText(formData.get("passwordConfirmation")),
  });
  if (!parsed.success) return validationErrorState(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return errorState(authMessage(error.code));

  await supabase.auth.signOut();
  redirect("/auth/login?notice=password-updated");
};

export const signOutAction = async (): Promise<void> => {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/auth/login?notice=signed-out");
};
