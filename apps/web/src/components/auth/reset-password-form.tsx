"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AuthHeading,
  authButtonClass,
  authInputClass,
  FormMessage,
  Spinner,
} from "@/components/auth/auth-ui";
import { focusFirstInvalid } from "@/components/auth/focus-first-invalid";
import { unwrap, useFocusOnMount } from "@/components/auth/use-auth-flows";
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
import { authErrorMessage, classifyAuthError } from "@/lib/auth/error-messages";
import {
  type FieldErrors,
  firstFieldErrors,
  formString,
  PASSWORD_MIN,
  resetPasswordSchema,
} from "@/lib/auth/schemas";
import { authHref } from "@/lib/auth/urls";

/** Shown for `?error=INVALID_TOKEN`, a missing token, or a token rejected on submit. */
export function ResetLinkInvalid({
  focusHeading = false,
}: {
  /** True when this replaces the form in place, so focus follows the swap. */
  focusHeading?: boolean;
}) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>(focusHeading);
  return (
    <FieldGroup>
      <AuthHeading
        title="Link expired."
        headingRef={focusHeading ? headingRef : undefined}
      >
        This reset link has expired or is invalid.
      </AuthHeading>
      <div className="flex flex-col gap-3">
        <Button
          variant="liquid"
          nativeButton={false}
          render={<Link href="/auth/forgot-password" />}
          className={authButtonClass}
        >
          Request a new link
        </Button>
        <FieldDescription className="text-center">
          <Link href="/auth/sign-in">Back to sign in</Link>
        </FieldDescription>
      </div>
    </FieldGroup>
  );
}

type FieldName = "password" | "confirmPassword";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [invalidToken, setInvalidToken] = useState(false);
  const [errors, setErrors] = useState<FieldErrors<FieldName>>({});
  const [formError, setFormError] = useState<string | null>(null);

  if (invalidToken) return <ResetLinkInvalid focusHeading />;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || done) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const parsed = resetPasswordSchema.safeParse({
      password: formString(data, "password"),
      confirmPassword: formString(data, "confirmPassword"),
    });
    if (!parsed.success) {
      const next = firstFieldErrors<FieldName>(parsed.error);
      setErrors(next);
      focusFirstInvalid(form, Object.keys(next));
      return;
    }
    setErrors({});
    setFormError(null);
    setPending(true);
    try {
      await unwrap(
        authClient.resetPassword({ newPassword: parsed.data.password, token }),
      );
      // No session is created: send them to sign in with the new password.
      setDone(true);
      router.replace(authHref("/auth/sign-in", { notice: "password-updated" }));
    } catch (err) {
      const kind = classifyAuthError(err);
      if (kind === "invalid_token") {
        setInvalidToken(true);
      } else if (kind === "weak_password") {
        setErrors({ password: authErrorMessage(err) });
      } else {
        setFormError(authErrorMessage(err));
      }
      setPending(false);
    }
  }

  const invalid = (f: FieldName) => (errors[f] ? true : undefined);

  return (
    <form
      method="post"
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-6"
    >
      <FieldGroup>
        <AuthHeading title="Choose a new password.">
          You&apos;ll use it to sign in to Ask Desk.
        </AuthHeading>
        {done ? (
          <FormMessage tone="success">
            Password updated. Taking you to sign in…
          </FormMessage>
        ) : null}
        {formError ? <FormMessage>{formError}</FormMessage> : null}
        {/* Lets password managers pair the new password with an account. */}
        <input
          type="text"
          name="username"
          autoComplete="username"
          hidden
          readOnly
          tabIndex={-1}
          aria-hidden="true"
        />
        <Field data-invalid={invalid("password")}>
          <FieldLabel htmlFor="password">New password</FieldLabel>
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
        <Field data-invalid={invalid("confirmPassword")}>
          <FieldLabel htmlFor="confirmPassword">
            Confirm new password
          </FieldLabel>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            aria-invalid={invalid("confirmPassword")}
            aria-describedby={
              errors.confirmPassword ? "confirmPassword-error" : undefined
            }
            className={authInputClass}
          />
          <FieldError id="confirmPassword-error">
            {errors.confirmPassword}
          </FieldError>
        </Field>
        <Field>
          <Button
            type="submit"
            variant="liquid"
            disabled={pending || done}
            className={authButtonClass}
          >
            {pending || done ? <Spinner /> : null}
            {pending || done ? "Updating password…" : "Update password"}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
}
