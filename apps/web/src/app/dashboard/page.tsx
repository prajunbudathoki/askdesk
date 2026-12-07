import type { Metadata } from "next";
import { Suspense } from "react";
import { OverviewTiles, OverviewTilesSkeleton } from "./overview-tiles";
import { SetupChecklist } from "./setup-checklist";

export const metadata: Metadata = {
  title: "Overview · Ask Desk",
};

export default function OverviewPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 p-4 md:p-6">
      <h1 className="font-semibold text-xl tracking-tight">Overview</h1>
      <Suspense fallback={<OverviewTilesSkeleton />}>
        <OverviewTiles />
      </Suspense>
      <SetupChecklist />
    </div>
  );
}
