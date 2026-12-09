import type { Metadata } from "next";
import { Suspense } from "react";
import { OverviewContent, OverviewSkeleton } from "./overview-content";

export const metadata: Metadata = {
  title: "Overview · Ask Desk",
};

export default function OverviewPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 p-4 md:p-6">
      <Suspense fallback={<OverviewSkeleton />}>
        <OverviewContent />
      </Suspense>
    </div>
  );
}
