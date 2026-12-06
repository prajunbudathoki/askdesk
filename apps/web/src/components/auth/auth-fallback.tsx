import { Skeleton } from "@/components/ui/skeleton";

const FIELD_KEYS = ["a", "b", "c", "d"];

/** Suspense fallback while an auth screen reads the request (session, search params). */
export function AuthFallback({ rows = 2 }: { rows?: number }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">Loading…</span>
      <div className="flex flex-col items-center gap-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-56" />
      </div>
      {FIELD_KEYS.slice(0, rows).map((key) => (
        <div key={key} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <Skeleton className="h-10 w-full" />
    </div>
  );
}
