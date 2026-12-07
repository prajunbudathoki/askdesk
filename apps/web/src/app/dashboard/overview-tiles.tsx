import { cn } from "cn";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { getTeammate } from "@/lib/auth/teammate";
import { getOverviewMetrics } from "@/lib/db/queries/overview";
import { withWorkspace } from "@/lib/db/with-workspace";
import { overviewTiles, type Tile } from "@/lib/overview/tiles";

const GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4";
const TILE = "flex flex-col gap-2 rounded-xl border bg-card p-4";

export async function OverviewTiles() {
  const teammate = await getTeammate();
  if (!teammate) redirect("/auth/sign-in?redirectTo=%2Fdashboard");
  const metrics = await withWorkspace(teammate.workspaceId, getOverviewMetrics);
  return (
    <section aria-label="Metrics" className={GRID}>
      {overviewTiles(metrics).map((tile) =>
        tile.key === "waiting" ? (
          <Link
            key={tile.key}
            href="/dashboard/inbox?tab=waiting"
            className={cn(
              TILE,
              "group transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            )}
          >
            <TileBody tile={tile} waiting />
          </Link>
        ) : (
          <div key={tile.key} className={TILE}>
            <TileBody tile={tile} />
          </div>
        ),
      )}
    </section>
  );
}

function TileBody({ tile, waiting }: { tile: Tile; waiting?: boolean }) {
  return (
    <>
      <span className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
        {waiting && (
          <span aria-hidden className="size-2 rounded-full bg-state-waiting" />
        )}
        {tile.label}
        {waiting && (
          <ArrowRightIcon
            aria-hidden
            className="ml-auto size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none"
          />
        )}
      </span>
      <span className="font-medium font-sans text-3xl tabular-nums tracking-tight">
        {tile.value}
      </span>
      <span className="text-muted-foreground text-xs">{tile.hint}</span>
    </>
  );
}

export function OverviewTilesSkeleton() {
  return (
    <div aria-hidden className={GRID}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={TILE}>
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-9 w-16" />
          <Skeleton className="h-3 w-40" />
        </div>
      ))}
    </div>
  );
}
