"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/form-controls";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";

import {
  requestPasswordResetAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
} from "../actions";

export const LoginForm = ({ next = "/dashboard" }: { readonly next?: string }) => {
  const [state, action] = useActionState(signInAction, INITIAL_ACTION_STATE);
  return (
    <form action={action} className="auth-form" noValidate>
      <input name="next" type="hidden" value={next} />
      <Field error={state.fieldErrors.email} id="login-email" label="E-posta">
        <TextInput autoComplete="email" id="login-email" name="email" required type="email" />
      </Field>
      <Field error={state.fieldErrors.password} id="login-password" label="Şifre">
        <TextInput
          autoComplete="current-password"
          id="login-password"
          name="password"
          required
          type="password"
        />
      </Field>
      <FormMessage message={state.message} status={state.status} />
      <SubmitButton>Giriş yap</SubmitButton>
      <Link className="text-link" href="/auth/forgot-password">
        Şifremi unuttum
      </Link>
    </form>
  );
};

export const RegisterForm = () => {
  const [state, action] = useActionState(signUpAction, INITIAL_ACTION_STATE);
  return (
    <form action={action} className="auth-form" noValidate>
      <Field error={state.fieldErrors.fullName} id="register-name" label="Ad soyad">
        <TextInput autoComplete="name" id="register-name" name="fullName" required />
      </Field>
      <Field error={state.fieldErrors.email} id="register-email" label="E-posta">
        <TextInput autoComplete="email" id="register-email" name="email" required type="email" />
      </Field>
      <Field
        error={state.fieldErrors.password}
        hint="En az 8 karakter, bir harf ve bir rakam."
        id="register-password"
        label="Şifre"
      >
        <TextInput
          autoComplete="new-password"
          id="register-password"
          name="password"
          required
          type="password"
        />
      </Field>
      <Field
        error={state.fieldErrors.passwordConfirmation}
        id="register-password-confirmation"
        label="Şifre tekrar"
      >
        <TextInput
          autoComplete="new-password"
          id="register-password-confirmation"
          name="passwordConfirmation"
          required
          type="password"
        />
      </Field>
      <label className="checkbox-row" htmlFor="termsAccepted">
        <input id="termsAccepted" name="termsAccepted" required type="checkbox" />
        Kullanım şartlarını ve gizlilik ilkelerini kabul ediyorum.
      </label>
      {state.fieldErrors.termsAccepted?.[0] ? (
        <p className="field-error">{state.fieldErrors.termsAccepted[0]}</p>
      ) : null}
      <FormMessage message={state.message} status={state.status} />
      <SubmitButton>Hesap oluştur</SubmitButton>
    </form>
  );
};

export const ForgotPasswordForm = () => {
  const [state, action] = useActionState(requestPasswordResetAction, INITIAL_ACTION_STATE);
  return (
    <form action={action} className="auth-form" noValidate>
      <Field error={state.fieldErrors.email} id="reset-email" label="E-posta">
        <TextInput autoComplete="email" id="reset-email" name="email" required type="email" />
      </Field>
      <FormMessage message={state.message} status={state.status} />
      <SubmitButton>Yenileme bağlantısı gönder</SubmitButton>
    </form>
  );
};

export const UpdatePasswordForm = () => {
  const [state, action] = useActionState(updatePasswordAction, INITIAL_ACTION_STATE);
  return (
    <form action={action} className="auth-form" noValidate>
      <Field error={state.fieldErrors.password} id="new-password" label="Yeni şifre">
        <TextInput
          autoComplete="new-password"
          id="new-password"
          name="password"
          required
          type="password"
        />
      </Field>
      <Field
        error={state.fieldErrors.passwordConfirmation}
        id="new-password-confirmation"
        label="Yeni şifre tekrar"
      >
        <TextInput
          autoComplete="new-password"
          id="new-password-confirmation"
          name="passwordConfirmation"
          required
          type="password"
        />
      </Field>
      <FormMessage message={state.message} status={state.status} />
      <SubmitButton>Şifreyi güncelle</SubmitButton>
    </form>
  );
};
