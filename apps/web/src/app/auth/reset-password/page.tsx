import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFallback } from "@/components/auth/auth-fallback";
import {
  ResetLinkInvalid,
  ResetPasswordForm,
} from "@/components/auth/reset-password-form";
import { firstParam } from "@/lib/auth/params";

export const metadata: Metadata = { title: "Choose a new password · Ask Desk" };

export default function ResetPasswordPage({
  searchParams,
}: PageProps<"/auth/reset-password">) {
  return (
    <Suspense fallback={<AuthFallback />}>
      <ResetPassword searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPassword({
  searchParams,
}: {
  searchParams: PageProps<"/auth/reset-password">["searchParams"];
}) {
  const params = await searchParams;
  const token = firstParam(params.token);
  // Neon redirects here with ?error=INVALID_TOKEN for an expired or used link.
  if (firstParam(params.error) || !token || token.length > 512) {
    return <ResetLinkInvalid />;
  }
  return <ResetPasswordForm token={token} />;
}
