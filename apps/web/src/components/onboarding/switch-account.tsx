"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/error-messages";

/** "Signed in as … · Use a different account": the way out of the Workspace step. */
export function SwitchAccount({ email }: { email: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  async function signOut() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await authClient.signOut();
      router.replace("/auth/sign-in");
      router.refresh();
    } catch (err) {
      inFlight.current = false;
      setPending(false);
      setError(authErrorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-2 text-center text-sm text-muted-foreground">
      <p className="text-balance">
        Signed in as{" "}
        <span className="font-medium wrap-break-word text-foreground">
          {email}
        </span>
        {" · "}
        <button
          type="button"
          disabled={pending}
          onClick={signOut}
          className="underline underline-offset-4 hover:text-foreground disabled:opacity-50"
        >
          {pending ? "Signing out…" : "Use a different account"}
        </button>
      </p>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
