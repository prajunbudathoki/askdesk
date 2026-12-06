import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFallback } from "@/components/auth/auth-fallback";
import { MissingEmail } from "@/components/auth/missing-email";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";
import { firstParam } from "@/lib/auth/params";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { emailSchema } from "@/lib/auth/schemas";

export const metadata: Metadata = { title: "Verify your email · Ask Desk" };

export default function VerifyEmailPage({
  searchParams,
}: PageProps<"/auth/verify-email">) {
  return (
    <Suspense fallback={<AuthFallback rows={1} />}>
      <VerifyEmail searchParams={searchParams} />
    </Suspense>
  );
}

async function VerifyEmail({
  searchParams,
}: {
  searchParams: PageProps<"/auth/verify-email">["searchParams"];
}) {
  const params = await searchParams;
  const email = emailSchema.safeParse(firstParam(params.email));
  if (!email.success) return <MissingEmail href="/auth/sign-up" />;
  return (
    <VerifyEmailForm
      email={email.data}
      redirectTo={safeRedirectPath(params.redirectTo)}
      resentOnSignIn={firstParam(params.reason) === "unverified"}
    />
  );
}
