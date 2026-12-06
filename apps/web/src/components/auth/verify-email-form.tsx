"use client";

import { REGEXP_ONLY_DIGITS } from "input-otp";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AuthHeading,
  authButtonClass,
  FormMessage,
  Spinner,
} from "@/components/auth/auth-ui";
import {
  RESEND_COOLDOWN_SECONDS,
  unwrap,
  useCooldown,
} from "@/components/auth/use-auth-flows";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { authClient } from "@/lib/auth/client";
import {
  type AuthErrorKind,
  authErrorMessage,
  classifyAuthError,
} from "@/lib/auth/error-messages";
import { OTP_LENGTH, otpSchema } from "@/lib/auth/schemas";
import { authHref } from "@/lib/auth/urls";

const OTP_SLOTS = Array.from({ length: OTP_LENGTH }, (_, i) => i);

/** Errors that mean the current code is dead: a new one must be sent. */
const NEEDS_NEW_CODE: AuthErrorKind[] = ["otp_expired", "too_many_attempts"];

export function VerifyEmailForm({
  email,
  redirectTo,
  resentOnSignIn,
}: {
  email: string;
  redirectTo: string;
  resentOnSignIn: boolean;
}) {
  const router = useRouter();
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<{
    kind: AuthErrorKind;
    message: string;
  } | null>(null);
  const [resendPending, setResendPending] = useState(false);
  const [resent, setResent] = useState(false);
  // The "we sent you a new code" notice from sign-in goes once they act.
  const [showSignInNotice, setShowSignInNotice] = useState(resentOnSignIn);
  // A code was just sent (by sign-up or sign-in), so start on cooldown.
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS, true);
  const inFlight = useRef(false);
  const resendInFlight = useRef(false);
  // The current code is dead (expired / too many tries) until a resend succeeds.
  const [needsNewCode, setNeedsNewCode] = useState(false);
  const otpRef = useRef<HTMLInputElement>(null);
  const resendRef = useRef<HTMLButtonElement>(null);

  async function verify(code: string) {
    if (inFlight.current || done) return;
    const parsed = otpSchema.safeParse(code);
    if (!parsed.success) {
      setError({
        kind: "unknown",
        message: parsed.error.issues[0]?.message ?? "",
      });
      return;
    }
    inFlight.current = true;
    setShowSignInNotice(false);
    setPending(true);
    setError(null);
    setResent(false);
    try {
      await unwrap(
        authClient.emailOtp.verifyEmail({ email, otp: parsed.data }),
      );
      // autoSignIn is on: the session cookie is set. Keep the pending state.
      setDone(true);
      router.replace(redirectTo);
      router.refresh();
    } catch (e) {
      const kind = classifyAuthError(e);
      setError({ kind, message: authErrorMessage(e) });
      if (NEEDS_NEW_CODE.includes(kind)) setNeedsNewCode(true);
      setOtp("");
      setPending(false);
      inFlight.current = false;
    }
  }

  async function resend() {
    if (resendInFlight.current) return;
    resendInFlight.current = true;
    setShowSignInNotice(false);
    setResendPending(true);
    setError(null);
    setResent(false);
    try {
      await unwrap(
        authClient.emailOtp.sendVerificationOtp({
          email,
          type: "email-verification",
        }),
      );
      setOtp("");
      setResent(true);
      setNeedsNewCode(false);
      cooldown.start();
    } catch (e) {
      setError({ kind: classifyAuthError(e), message: authErrorMessage(e) });
    } finally {
      resendInFlight.current = false;
      setResendPending(false);
    }
  }

  const codeIsDead = needsNewCode;
  // A dead code can't wait out the cooldown: the only way forward is a new one.
  const resendLocked = cooldown.active && !codeIsDead;

  // The input is disabled while verifying; give focus back so they can retype.
  useEffect(() => {
    if (pending) return;
    // A dead code disables the input; Resend is the next step, so focus it.
    if (codeIsDead) resendRef.current?.focus();
    else otpRef.current?.focus();
  }, [pending, codeIsDead]);

  return (
    <form
      method="post"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void verify(otp);
      }}
      className="flex flex-col gap-6"
    >
      <FieldGroup>
        <AuthHeading title="Check your email.">
          Enter the 6-digit code we sent to{" "}
          <span className="font-medium wrap-break-word text-foreground">
            {email}
          </span>
          . It expires in 15 minutes.
        </AuthHeading>

        {showSignInNotice ? (
          <FormMessage tone="success">
            Your email isn&apos;t verified yet. We sent you a new code.
          </FormMessage>
        ) : null}
        {resent ? (
          <FormMessage tone="success">
            We sent a new code. Check your inbox.
          </FormMessage>
        ) : null}

        <Field data-invalid={error ? true : undefined} className="items-center">
          <FieldLabel htmlFor="otp" className="sr-only">
            Verification code
          </FieldLabel>
          <InputOTP
            ref={otpRef}
            id="otp"
            name="otp"
            maxLength={OTP_LENGTH}
            pattern={REGEXP_ONLY_DIGITS}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={otp}
            onChange={(value) => {
              setOtp(value);
              if (error && !codeIsDead) setError(null);
            }}
            onComplete={(value: string) => void verify(value)}
            disabled={pending || codeIsDead}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "otp-error" : undefined}
            containerClassName="justify-center"
          >
            <InputOTPGroup className="gap-1.5 *:data-[slot=input-otp-slot]:size-11 *:data-[slot=input-otp-slot]:rounded-md *:data-[slot=input-otp-slot]:border *:data-[slot=input-otp-slot]:text-lg">
              {OTP_SLOTS.map((slot) => (
                <InputOTPSlot
                  key={slot}
                  index={slot}
                  aria-invalid={error ? true : undefined}
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
          <FieldError id="otp-error" className="text-center">
            {error?.message}
          </FieldError>
        </Field>

        <Field>
          <Button
            type="submit"
            variant="liquid"
            disabled={pending || otp.length !== OTP_LENGTH || codeIsDead}
            className={authButtonClass}
          >
            {pending ? <Spinner /> : null}
            {pending ? "Verifying…" : "Verify email"}
          </Button>
          <Button
            ref={resendRef}
            type="button"
            variant="glass"
            disabled={resendPending || resendLocked || pending}
            onClick={resend}
            className={authButtonClass}
          >
            {resendPending ? <Spinner /> : null}
            {resendPending
              ? "Sending code…"
              : resendLocked
                ? `Resend code in ${cooldown.remaining}s`
                : "Resend code"}
          </Button>
          <FieldDescription className="text-center">
            Wrong address?{" "}
            <Link href={authHref("/auth/sign-up", { redirectTo })}>
              Use a different email
            </Link>
          </FieldDescription>
          {/* Sign-up with an existing email "succeeds" (no account enumeration), so offer a way out. */}
          <FieldDescription className="text-center">
            Already verified?{" "}
            <Link href={authHref("/auth/sign-in", { redirectTo })}>
              Sign in
            </Link>
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}
