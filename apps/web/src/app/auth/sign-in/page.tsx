import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthFallback } from "@/components/auth/auth-fallback";
import { SignInForm } from "@/components/auth/sign-in-form";
import { callbackErrorMessage, noticeMessage } from "@/lib/auth/error-messages";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in · Ask Desk" };

export default function SignInPage({
  searchParams,
}: PageProps<"/auth/sign-in">) {
  return (
    <Suspense fallback={<AuthFallback />}>
      <SignIn searchParams={searchParams} />
    </Suspense>
  );
}

async function SignIn({
  searchParams,
}: {
  searchParams: PageProps<"/auth/sign-in">["searchParams"];
}) {
  const [params, session] = await Promise.all([searchParams, getSession()]);
  const redirectTo = safeRedirectPath(params.redirectTo);
  // Already signed in: skip the form. The dashboard routes to the Workspace step if needed.
  if (session?.user) redirect(redirectTo);
  return (
    <SignInForm
      redirectTo={redirectTo}
      callbackError={callbackErrorMessage(params.error)}
      notice={noticeMessage(params.notice)}
    />
  );
}
