"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AuthHeading,
  authButtonClass,
  authInputClass,
  FormMessage,
  Spinner,
} from "@/components/auth/auth-ui";
import {
  RESEND_COOLDOWN_SECONDS,
  unwrap,
  useCooldown,
  useFocusOnMount,
} from "@/components/auth/use-auth-flows";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/error-messages";
import { forgotPasswordSchema } from "@/lib/auth/schemas";
import { absoluteUrl } from "@/lib/auth/urls";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS);
  const emailRef = useRef<HTMLInputElement>(null);
  // After "Use a different email", the button that had focus is gone.
  const [returnedToForm, setReturnedToForm] = useState(false);
  useEffect(() => {
    if (returnedToForm && !sentTo) emailRef.current?.focus();
  }, [returnedToForm, sentTo]);

  async function send(address: string, isResend: boolean) {
    setPending(true);
    setError(null);
    setResent(false);
    try {
      // Always succeeds for unknown addresses, so this can't reveal accounts.
      await unwrap(
        authClient.requestPasswordReset({
          email: address,
          redirectTo: absoluteUrl(
            window.location.origin,
            "/auth/reset-password",
          ),
        }),
      );
      setSentTo(address);
      setResent(isResend);
      cooldown.start();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setPending(false);
    }
  }

  if (sentTo) {
    return (
      <ResetLinkSent
        sentTo={sentTo}
        resent={resent}
        error={error}
        pending={pending}
        cooldown={cooldown}
        onResend={() => send(sentTo, true)}
        onUseDifferentEmail={() => {
          setSentTo(null);
          setResent(false);
          setError(null);
          setReturnedToForm(true);
        }}
      />
    );
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const parsed = forgotPasswordSchema.safeParse({ email });
        if (!parsed.success) {
          setFieldError(parsed.error.issues[0]?.message ?? null);
          emailRef.current?.focus();
          return;
        }
        setFieldError(null);
        void send(parsed.data.email, false);
      }}
      className="flex flex-col gap-6"
    >
      <FieldGroup>
        <AuthHeading title="Reset your password.">
          Enter your email and we&apos;ll send you a reset link.
        </AuthHeading>
        {error ? <FormMessage>{error}</FormMessage> : null}
        <Field data-invalid={fieldError ? true : undefined}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldError(null);
            }}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? "email-error" : undefined}
            className={authInputClass}
          />
          <FieldError id="email-error">{fieldError}</FieldError>
        </Field>
        <Field>
          <Button
            type="submit"
            variant="liquid"
            disabled={pending}
            className={authButtonClass}
          >
            {pending ? <Spinner /> : null}
            {pending ? "Sending link…" : "Send reset link"}
          </Button>
          <FieldDescription className="text-center">
            Remembered it? <Link href="/auth/sign-in">Sign in</Link>
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}

/** Replaces the form in place once a link is sent; focus moves to its heading. */
function ResetLinkSent({
  sentTo,
  resent,
  error,
  pending,
  cooldown,
  onResend,
  onUseDifferentEmail,
}: {
  sentTo: string;
  resent: boolean;
  error: string | null;
  pending: boolean;
  cooldown: ReturnType<typeof useCooldown>;
  onResend: () => void;
  onUseDifferentEmail: () => void;
}) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  return (
    <FieldGroup>
      <AuthHeading title="Check your email." headingRef={headingRef}>
        If an account exists for{" "}
        <span className="font-medium wrap-break-word text-foreground">
          {sentTo}
        </span>
        , we&apos;ve emailed a reset link.
      </AuthHeading>
      {resent ? (
        <FormMessage tone="success">
          We sent another link. Check your inbox.
        </FormMessage>
      ) : null}
      {error ? <FormMessage>{error}</FormMessage> : null}
      <div className="flex flex-col gap-3">
        <Button
          type="button"
          variant="glass"
          disabled={pending || cooldown.active}
          onClick={onResend}
          className={authButtonClass}
        >
          {pending ? <Spinner /> : null}
          {pending
            ? "Sending link…"
            : cooldown.active
              ? `Resend link in ${cooldown.remaining}s`
              : "Resend link"}
        </Button>
        <FieldDescription className="text-center">
          <button
            type="button"
            className="underline underline-offset-4 hover:text-primary"
            onClick={onUseDifferentEmail}
          >
            Use a different email
          </button>{" "}
          or <Link href="/auth/sign-in">back to sign in</Link>
        </FieldDescription>
      </div>
    </FieldGroup>
  );
}
