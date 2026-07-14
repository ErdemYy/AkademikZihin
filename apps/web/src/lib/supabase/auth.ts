import type { User } from "@supabase/supabase-js";

import { createClient } from "./server";

export class AuthRequiredError extends Error {
  public constructor() {
    super("Bu işlem için doğrulanmış bir kullanıcı oturumu gerekiyor.");
    this.name = "AuthRequiredError";
  }
}

export const getAuthenticatedUser = async (): Promise<User | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    return null;
  }

  return data.user;
};

export const requireAuthenticatedUser = async (): Promise<User> => {
  const user = await getAuthenticatedUser();

  if (!user) {
    throw new AuthRequiredError();
  }

  return user;
};

export const signOut = async (): Promise<void> => {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw new Error("Oturum güvenli biçimde kapatılamadı.");
  }
};
