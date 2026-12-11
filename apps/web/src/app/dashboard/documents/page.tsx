import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DocumentList } from "@/components/documents/document-list";
import { DocumentUploader } from "@/components/documents/document-uploader";
import { RefreshWhileProcessing } from "@/components/documents/refresh-while-processing";
import { Skeleton } from "@/components/ui/skeleton";
import { getTeammate } from "@/lib/auth/teammate";
import { listDocuments } from "@/lib/db/queries/documents";
import { withWorkspace } from "@/lib/db/with-workspace";
import {
  formatSize,
  isInProgress,
  toDisplayDocuments,
} from "@/lib/documents/display";
import { DOCUMENTS_MAX } from "@/lib/documents/upload";
import { formatDateTime, relativeTime } from "@/lib/inbox/format";

export const metadata: Metadata = { title: "Documents · Ask Desk" };

// Applies to this page's Server Actions, and so to the Document processing
// they schedule with `after()` (parsing and embedding can take minutes).
export const maxDuration = 300;

export default function DocumentsPage() {
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-8 p-4 md:p-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-medium text-2xl leading-tight tracking-tight">
          Documents
        </h1>
        <p className="text-muted-foreground text-sm">
          The Assistant answers only from these files. Anything they don't cover
          goes to your team.
        </p>
      </header>
      <Suspense fallback={<DocumentsSkeleton />}>
        <DocumentsContent />
      </Suspense>
    </div>
  );
}

async function DocumentsContent() {
  const teammate = await getTeammate();
  if (!teammate) redirect("/auth/sign-in?redirectTo=%2Fdashboard%2Fdocuments");

  const records = await withWorkspace(teammate.workspaceId, listDocuments);
  const now = new Date();
  const documents = toDisplayDocuments(records, now);
  const names = new Set(records.map((r) => r.name));
  const active = documents.some((d) => isInProgress(d.display));

  return (
    <>
      <DocumentUploader existingNames={[...names]} />
      <section
        aria-labelledby="documents-list-title"
        className="flex flex-col gap-4 rounded-[10px] border bg-card p-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2
            id="documents-list-title"
            className="font-medium text-lg leading-tight"
          >
            Your Documents
          </h2>
          <p className="text-muted-foreground text-xs tabular-nums">
            {names.size} of {DOCUMENTS_MAX} Documents
          </p>
        </div>
        {documents.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-8 text-center text-muted-foreground text-sm">
            No Documents yet: the Assistant is handing everything to your team.
          </p>
        ) : (
          <DocumentList
            documents={documents.map((d) => ({
              id: d.id,
              name: d.name,
              contentType: d.contentType,
              display: d.display,
              replacing: d.replacing,
              size: formatSize(d.sizeBytes),
              uploadedAgo: relativeTime(d.createdAt, now),
              uploadedAt: formatDateTime(d.createdAt),
            }))}
          />
        )}
      </section>
      <RefreshWhileProcessing active={active} />
    </>
  );
}

function DocumentsSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-8">
      <Skeleton className="h-44 rounded-[10px]" />
      <Skeleton className="h-64 rounded-[10px]" />
    </div>
  );
}
