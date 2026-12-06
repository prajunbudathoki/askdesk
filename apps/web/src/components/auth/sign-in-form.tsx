"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { type PasswordFormState, signInWithPassword } from "@/app/auth/actions";
import {
  AuthHeading,
  authButtonClass,
  authInputClass,
  FormMessage,
  GoogleIcon,
  Spinner,
} from "@/components/auth/auth-ui";
import { focusFirstInvalid } from "@/components/auth/focus-first-invalid";
import {
  actionRequestErrorMessage,
  requestMagicLink,
  useGoogleSignIn,
} from "@/components/auth/use-auth-flows";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { CallbackError } from "@/lib/auth/error-messages";
import { authErrorMessage } from "@/lib/auth/error-messages";
import { emailSchema, formString } from "@/lib/auth/schemas";
import { authHref } from "@/lib/auth/urls";
import { withActionFallback } from "@/lib/forms/action-fallback";

const initialState: PasswordFormState = {};

const signInAction = withActionFallback(
  signInWithPassword,
  (err, _prev, formData): PasswordFormState => ({
    formError: actionRequestErrorMessage(err),
    values: { email: formString(formData, "email") },
  }),
);

export function SignInForm({
  redirectTo,
  callbackError,
  notice,
}: {
  redirectTo: string;
  callbackError: CallbackError | null;
  notice: string | null;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [state, formAction, passwordPending] = useActionState(
    signInAction,
    initialState,
  );
  const google = useGoogleSignIn(redirectTo);
  useEffect(() => {
    focusFirstInvalid(formRef.current, Object.keys(state.fieldErrors ?? {}));
  }, [state]);
  const [magicPending, setMagicPending] = useState(false);
  const [magicEmailError, setMagicEmailError] = useState<string | null>(null);
  const [magicError, setMagicError] = useState<string | null>(null);
  // Hide the landing-page error/notice once the user acts on the form.
  const [touched, setTouched] = useState(false);

  const busy = passwordPending || google.pending || magicPending;
  // Last submit's field errors are stale while the next one is in flight.
  const fieldErrors = passwordPending ? undefined : state.fieldErrors;
  const emailError = magicEmailError ?? fieldErrors?.email;
  const formError = magicError ?? google.error ?? state.formError;

  async function sendMagicLink() {
    setTouched(true);
    setMagicError(null);
    google.clearError();
    const raw = formRef.current
      ? new FormData(formRef.current).get("email")
      : "";
    const parsed = emailSchema.safeParse(typeof raw === "string" ? raw : "");
    if (!parsed.success) {
      setMagicEmailError(
        parsed.error.issues[0]?.message === "Enter your email."
          ? "Enter your email to get a sign-in link."
          : (parsed.error.issues[0]?.message ?? null),
      );
      emailRef.current?.focus();
      return;
    }
    setMagicEmailError(null);
    setMagicPending(true);
    try {
      await requestMagicLink({ email: parsed.data, redirectTo });
      router.push(
        authHref("/auth/magic-link", { email: parsed.data, redirectTo }),
      );
    } catch (e) {
      setMagicError(authErrorMessage(e));
      setMagicPending(false);
    }
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      onSubmit={() => {
        setTouched(true);
        setMagicEmailError(null);
        setMagicError(null);
        google.clearError();
      }}
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <FieldGroup>
        <AuthHeading title="Welcome back.">
          Sign in to your Ask Desk account.
        </AuthHeading>

        {!touched && notice ? (
          <FormMessage tone="success">{notice}</FormMessage>
        ) : null}
        {!touched && callbackError ? (
          <FormMessage>
            {callbackError.message}
            {callbackError.kind === "expired_link" ? (
              <>
                {" "}
                <button
                  type="button"
                  disabled={busy}
                  className="font-medium underline underline-offset-4 hover:text-primary"
                  onClick={sendMagicLink}
                >
                  Send a new link
                </button>
              </>
            ) : null}
          </FormMessage>
        ) : null}
        {formError ? <FormMessage>{formError}</FormMessage> : null}

        <Field data-invalid={emailError ? true : undefined}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@company.com"
            defaultValue={state.values?.email}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "email-error" : undefined}
            onChange={() => setMagicEmailError(null)}
            className={authInputClass}
          />
          <FieldError id="email-error">{emailError}</FieldError>
        </Field>
        <Field data-invalid={fieldErrors?.password ? true : undefined}>
          <div className="flex items-center">
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Link
              href="/auth/forgot-password"
              className="ml-auto text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Forgot your password?
            </Link>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={fieldErrors?.password ? true : undefined}
            aria-describedby={
              fieldErrors?.password ? "password-error" : undefined
            }
            className={authInputClass}
          />
          <FieldError id="password-error">{fieldErrors?.password}</FieldError>
        </Field>
        <Field>
          <Button
            type="submit"
            variant="liquid"
            disabled={busy}
            className={authButtonClass}
          >
            {passwordPending ? <Spinner /> : null}
            {passwordPending ? "Signing in…" : "Sign in"}
          </Button>
        </Field>

        <FieldSeparator>Or</FieldSeparator>

        <Field>
          <Button
            type="button"
            variant="glass"
            disabled={busy}
            onClick={() => {
              setTouched(true);
              google.start();
            }}
            className={authButtonClass}
          >
            {google.pending ? <Spinner /> : <GoogleIcon />}
            Continue with Google
          </Button>
          <Button
            type="button"
            variant="glass"
            disabled={busy}
            onClick={sendMagicLink}
            className={authButtonClass}
          >
            {magicPending ? <Spinner /> : null}
            {magicPending ? "Sending link…" : "Email me a sign-in link"}
          </Button>
          <FieldDescription className="text-center">
            Don&apos;t have an account?{" "}
            <Link href={authHref("/auth/sign-up", { redirectTo })}>
              Sign up
            </Link>
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}
