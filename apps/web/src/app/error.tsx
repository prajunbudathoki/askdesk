"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Fallback for unexpected runtime errors below the root layout. */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-svh flex-1 flex-col items-center justify-center gap-6 bg-background px-6 py-16 text-center text-foreground">
      <div className="flex max-w-sm flex-col gap-1.5">
        <h1 className="text-2xl leading-[1.2] font-medium tracking-[-0.01em]">
          Something went wrong.
        </h1>
        <p className="text-sm leading-normal text-balance text-muted-foreground">
          This page didn&apos;t load. Try again, or head back to the start.
        </p>
      </div>
      <div className="flex w-full max-w-xs flex-col gap-3">
        <Button
          type="button"
          variant="liquid"
          className="h-10 w-full"
          onClick={() => retry()}
        >
          Try again
        </Button>
        <Button
          variant="glass"
          nativeButton={false}
          render={<Link href="/" />}
          className="h-10 w-full"
        >
          Go to home page
        </Button>
      </div>
    </main>
  );
}
