import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFallback } from "@/components/auth/auth-fallback";
import { MagicLinkSent } from "@/components/auth/magic-link-sent";
import { MissingEmail } from "@/components/auth/missing-email";
import { firstParam } from "@/lib/auth/params";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { emailSchema } from "@/lib/auth/schemas";

export const metadata: Metadata = { title: "Check your email · Ask Desk" };

export default function MagicLinkPage({
  searchParams,
}: PageProps<"/auth/magic-link">) {
  return (
    <Suspense fallback={<AuthFallback rows={0} />}>
      <MagicLink searchParams={searchParams} />
    </Suspense>
  );
}

async function MagicLink({
  searchParams,
}: {
  searchParams: PageProps<"/auth/magic-link">["searchParams"];
}) {
  const params = await searchParams;
  const email = emailSchema.safeParse(firstParam(params.email));
  if (!email.success) return <MissingEmail href="/auth/sign-in" />;
  return (
    <MagicLinkSent
      email={email.data}
      redirectTo={safeRedirectPath(params.redirectTo)}
    />
  );
}
