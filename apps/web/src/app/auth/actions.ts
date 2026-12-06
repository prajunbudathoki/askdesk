"use server";

import { redirect } from "next/navigation";
import {
  type AuthErrorKind,
  authErrorMessage,
  classifyAuthError,
} from "@/lib/auth/error-messages";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import {
  type FieldErrors,
  firstFieldErrors,
  formString,
  signInSchema,
  signUpSchema,
} from "@/lib/auth/schemas";
import { auth } from "@/lib/auth/server";
import { authHref } from "@/lib/auth/urls";

export type PasswordFormState = {
  fieldErrors?: FieldErrors<"name" | "email" | "password">;
  formError?: string;
  errorKind?: AuthErrorKind;
  /** Echoed back so the form keeps them after React resets it. Never the password. */
  values?: { name?: string; email?: string };
};

// Server Actions are public endpoints: everything below is re-derived from
// the submitted FormData and validated here, never trusted from the client.

export async function signInWithPassword(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const redirectTo = safeRedirectPath(formString(formData, "redirectTo"));
  const email = formString(formData, "email");
  const parsed = signInSchema.safeParse({
    email,
    password: formString(formData, "password"),
  });
  if (!parsed.success) {
    return { fieldErrors: firstFieldErrors(parsed.error), values: { email } };
  }

  const { error } = await auth.signIn.email({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    const kind = classifyAuthError(error);
    if (kind === "email_not_confirmed") {
      // Neon has already emailed a fresh code on this sign-in attempt.
      redirect(
        authHref("/auth/verify-email", {
          email: parsed.data.email,
          redirectTo,
          reason: "unverified",
        }),
      );
    }
    return {
      formError: authErrorMessage(error),
      errorKind: kind,
      values: { email: parsed.data.email },
    };
  }
  redirect(redirectTo);
}

export async function signUpWithPassword(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const redirectTo = safeRedirectPath(formString(formData, "redirectTo"));
  const values = {
    name: formString(formData, "name"),
    email: formString(formData, "email"),
  };
  const parsed = signUpSchema.safeParse({
    ...values,
    password: formString(formData, "password"),
  });
  if (!parsed.success) {
    return { fieldErrors: firstFieldErrors(parsed.error), values };
  }

  const { error } = await auth.signUp.email({
    name: parsed.data.name,
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    const kind = classifyAuthError(error);
    if (kind === "weak_password") {
      return {
        fieldErrors: { password: authErrorMessage(error) },
        values: { name: parsed.data.name, email: parsed.data.email },
      };
    }
    return {
      formError: authErrorMessage(error),
      errorKind: kind,
      values: { name: parsed.data.name, email: parsed.data.email },
    };
  }
  // No session yet: email+password accounts verify with a 6-digit code first.
  redirect(
    authHref("/auth/verify-email", { email: parsed.data.email, redirectTo }),
  );
}
