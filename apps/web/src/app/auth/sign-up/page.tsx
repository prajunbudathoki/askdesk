import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthFallback } from "@/components/auth/auth-fallback";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Create account · Ask Desk" };

export default function SignUpPage({
  searchParams,
}: PageProps<"/auth/sign-up">) {
  return (
    <Suspense fallback={<AuthFallback rows={3} />}>
      <SignUp searchParams={searchParams} />
    </Suspense>
  );
}

async function SignUp({
  searchParams,
}: {
  searchParams: PageProps<"/auth/sign-up">["searchParams"];
}) {
  const [params, session] = await Promise.all([searchParams, getSession()]);
  const redirectTo = safeRedirectPath(params.redirectTo);
  if (session?.user) redirect(redirectTo);
  return <SignUpForm redirectTo={redirectTo} />;
}
