"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { type PasswordFormState, signUpWithPassword } from "@/app/auth/actions";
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
import { authErrorMessage } from "@/lib/auth/error-messages";
import {
  emailSchema,
  formString,
  nameSchema,
  PASSWORD_MIN,
} from "@/lib/auth/schemas";
import { authHref } from "@/lib/auth/urls";
import { withActionFallback } from "@/lib/forms/action-fallback";

const initialState: PasswordFormState = {};

const signUpAction = withActionFallback(
  signUpWithPassword,
  (err, _prev, formData): PasswordFormState => ({
    formError: actionRequestErrorMessage(err),
    values: {
      name: formString(formData, "name"),
      email: formString(formData, "email"),
    },
  }),
);

type FieldName = "name" | "email" | "password";

export function SignUpForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [state, formAction, passwordPending] = useActionState(
    signUpAction,
    initialState,
  );
  const google = useGoogleSignIn(redirectTo);
  useEffect(() => {
    focusFirstInvalid(formRef.current, Object.keys(state.fieldErrors ?? {}));
  }, [state]);
  const [magicPending, setMagicPending] = useState(false);
  const [magicEmailError, setMagicEmailError] = useState<string | null>(null);
  const [magicError, setMagicError] = useState<string | null>(null);

  const busy = passwordPending || google.pending || magicPending;
  const errors: Partial<Record<FieldName, string>> = {
    ...state.fieldErrors,
    ...(magicEmailError ? { email: magicEmailError } : {}),
  };
  const formError = magicError ?? google.error ?? state.formError;
  const signInHref = authHref("/auth/sign-in", { redirectTo });

  async function sendMagicLink() {
    setMagicError(null);
    google.clearError();
    const data = formRef.current
      ? new FormData(formRef.current)
      : new FormData();
    const rawEmail = data.get("email");
    const parsed = emailSchema.safeParse(
      typeof rawEmail === "string" ? rawEmail : "",
    );
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? null;
      setMagicEmailError(
        message === "Enter your email."
          ? "Enter your email to get a sign-in link."
          : message,
      );
      emailRef.current?.focus();
      return;
    }
    setMagicEmailError(null);
    // Name is optional for a link; use it only when it's valid.
    const rawName = data.get("name");
    const name = nameSchema.safeParse(
      typeof rawName === "string" ? rawName : "",
    );
    setMagicPending(true);
    try {
      await requestMagicLink({
        email: parsed.data,
        name: name.success ? name.data : undefined,
        redirectTo,
      });
      router.push(
        authHref("/auth/magic-link", { email: parsed.data, redirectTo }),
      );
    } catch (e) {
      setMagicError(authErrorMessage(e));
      setMagicPending(false);
    }
  }

  const invalid = (f: FieldName) => (errors[f] ? true : undefined);
  const describedBy = (f: FieldName) => (errors[f] ? `${f}-error` : undefined);

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      onSubmit={() => {
        setMagicEmailError(null);
        setMagicError(null);
        google.clearError();
      }}
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <FieldGroup>
        <AuthHeading title="Create your account.">
          Set up Ask Desk for your team.
        </AuthHeading>

        {formError ? (
          <FormMessage>
            {formError}
            {state.errorKind === "user_exists" &&
            formError === state.formError ? (
              <>
                {" "}
                <Link
                  href={signInHref}
                  className="font-medium underline underline-offset-4 hover:text-primary"
                >
                  Sign in instead
                </Link>
              </>
            ) : null}
          </FormMessage>
        ) : null}

        <Field data-invalid={invalid("name")}>
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Ada Lovelace"
            defaultValue={state.values?.name}
            aria-invalid={invalid("name")}
            aria-describedby={describedBy("name")}
            className={authInputClass}
          />
          <FieldError id="name-error">{errors.name}</FieldError>
        </Field>
        <Field data-invalid={invalid("email")}>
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
            aria-invalid={invalid("email")}
            aria-describedby={describedBy("email")}
            onChange={() => setMagicEmailError(null)}
            className={authInputClass}
          />
          <FieldError id="email-error">{errors.email}</FieldError>
        </Field>
        <Field data-invalid={invalid("password")}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            aria-invalid={invalid("password")}
            aria-describedby={
              errors.password ? "password-error" : "password-hint"
            }
            className={authInputClass}
          />
          {errors.password ? (
            <FieldError id="password-error">{errors.password}</FieldError>
          ) : (
            <FieldDescription id="password-hint">
              At least {PASSWORD_MIN} characters.
            </FieldDescription>
          )}
        </Field>
        <Field>
          <Button
            type="submit"
            variant="liquid"
            disabled={busy}
            className={authButtonClass}
          >
            {passwordPending ? <Spinner /> : null}
            {passwordPending ? "Creating account…" : "Create account"}
          </Button>
        </Field>

        <FieldSeparator>Or</FieldSeparator>

        <Field>
          <Button
            type="button"
            variant="glass"
            disabled={busy}
            onClick={() => {
              setMagicError(null);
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
            Already have an account? <Link href={signInHref}>Sign in</Link>
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}
