import { z } from "zod";

const email = z.email("Geçerli bir e-posta adresi girin.").max(320);
const password = z
  .string()
  .min(8, "Şifre en az 8 karakter olmalıdır.")
  .max(128, "Şifre en fazla 128 karakter olabilir.")
  .regex(/[A-Za-zÇĞİÖŞÜçğıöşü]/, "Şifre en az bir harf içermelidir.")
  .regex(/\d/, "Şifre en az bir rakam içermelidir.");

export const loginSchema = z.object({ email, password: z.string().min(1, "Şifre gereklidir.") });

export const registerSchema = z
  .object({
    email,
    fullName: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalıdır.").max(100),
    password,
    passwordConfirmation: z.string(),
    termsAccepted: z.literal(true, { error: "Kullanım şartlarını kabul etmelisiniz." }),
  })
  .refine((values) => values.password === values.passwordConfirmation, {
    message: "Şifreler eşleşmiyor.",
    path: ["passwordConfirmation"],
  });

export const forgotPasswordSchema = z.object({ email });

export const updatePasswordSchema = z
  .object({ password, passwordConfirmation: z.string() })
  .refine((values) => values.password === values.passwordConfirmation, {
    message: "Şifreler eşleşmiyor.",
    path: ["passwordConfirmation"],
  });
