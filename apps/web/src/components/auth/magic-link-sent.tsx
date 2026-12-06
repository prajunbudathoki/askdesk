"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AuthHeading,
  authButtonClass,
  FormMessage,
  Spinner,
} from "@/components/auth/auth-ui";
import {
  RESEND_COOLDOWN_SECONDS,
  requestMagicLink,
  useCooldown,
  useFocusOnMount,
} from "@/components/auth/use-auth-flows";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldGroup } from "@/components/ui/field";
import { authErrorMessage } from "@/lib/auth/error-messages";
import { authHref } from "@/lib/auth/urls";

export function MagicLinkSent({
  email,
  redirectTo,
}: {
  email: string;
  redirectTo: string;
}) {
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS, true);
  const [pending, setPending] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Reached by client navigation from sign-in/sign-up: land focus on the new view.
  const headingRef = useFocusOnMount<HTMLHeadingElement>();

  async function resend() {
    setPending(true);
    setError(null);
    setResent(false);
    try {
      await requestMagicLink({ email, redirectTo });
      setResent(true);
      cooldown.start();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <FieldGroup>
      <AuthHeading title="Check your email." headingRef={headingRef}>
        We sent a sign-in link to{" "}
        <span className="font-medium wrap-break-word text-foreground">
          {email}
        </span>
        . It expires in 15 minutes.
      </AuthHeading>

      {resent ? (
        <FormMessage tone="success">
          We sent a new link. Check your inbox.
        </FormMessage>
      ) : null}
      {error ? <FormMessage>{error}</FormMessage> : null}

      <div className="flex flex-col gap-3">
        <Button
          type="button"
          variant="glass"
          disabled={pending || cooldown.active}
          onClick={resend}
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
          Wrong address?{" "}
          <Link href={authHref("/auth/sign-in", { redirectTo })}>
            Use a different email
          </Link>
        </FieldDescription>
      </div>
    </FieldGroup>
  );
}
