"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Error boundary inside the dashboard layout, so the sidebar stays. */
export default function DashboardError({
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
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <p className="text-sm leading-normal text-muted-foreground">
        Couldn&apos;t load this page.
      </p>
      <Button type="button" variant="glass" onClick={() => retry()}>
        Retry
      </Button>
    </div>
  );
}
