"use client";

import { useEffect } from "react";
import "./globals.css";

/**
 * Replaces the root layout when it fails, so it renders its own document.
 * Kept to plain elements: nothing that could itself depend on the failed layout.
 */
export default function GlobalError({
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
    <html lang="en" className="dark h-full antialiased">
      <body
        className="flex min-h-full flex-col bg-background font-sans text-foreground"
        style={{ backgroundColor: "#000", color: "#fff" }}
      >
        <title>Something went wrong · Ask Desk</title>
        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
          <div className="flex max-w-sm flex-col gap-1.5">
            <h1 className="text-2xl font-medium">Something went wrong.</h1>
            <p className="text-sm text-muted-foreground">
              Ask Desk didn&apos;t load. Try again, or head back to the start.
            </p>
          </div>
          <div className="flex flex-col items-center gap-3 text-sm">
            <button
              type="button"
              onClick={() => retry()}
              className="h-10 rounded-full bg-foreground px-5 font-medium text-background"
            >
              Try again
            </button>
            {/* A full page load: the client router may be what failed. */}
            <a href="/" className="underline underline-offset-4">
              Go to home page
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
