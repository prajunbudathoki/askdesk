import { loaderScript } from "@/lib/widget/runtime/loader";

/**
 * The install snippet's script (TECH-STACK §8). Static: it reads the
 * Workspace from its own `data-workspace` attribute and the app origin from
 * its own src. Short cache so loader fixes reach sites quickly.
 */
export function GET() {
  return new Response(loaderScript(), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
