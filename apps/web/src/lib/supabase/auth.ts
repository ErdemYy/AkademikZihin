import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { AppError } from "../errors";
import { createClient } from "./server";

export class AuthRequiredError extends Error {
  public constructor() {
    super("Bu işlem için doğrulanmış bir kullanıcı oturumu gerekiyor.");
    this.name = "AuthRequiredError";
  }
}

export const getCurrentUser = async (): Promise<User | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    return null;
  }

  return data.user;
};

export const requireAuthenticatedUser = async (): Promise<User> => {
  const user = await getCurrentUser();

  if (!user) {
    throw new AppError("AUTH_REQUIRED", "Bu işlem için giriş yapmanız gerekiyor.");
  }

  return user;
};

export const requirePageUser = async (): Promise<User> => {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  return user;
};

export const signOut = async (): Promise<void> => {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw new Error("Oturum güvenli biçimde kapatılamadı.");
  }
};

export { getCurrentUser as getAuthenticatedUser };
