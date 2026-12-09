import { CircleCheckIcon, CircleDashedIcon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AllowedDomains } from "@/components/settings/allowed-domains";
import { InstallSnippet } from "@/components/settings/install-snippet";
import { Skeleton } from "@/components/ui/skeleton";
import { getTeammate, getTeammateRole } from "@/lib/auth/teammate";
import { listAllowedDomains } from "@/lib/db/queries/allowed-domains";
import { getInstallStatus } from "@/lib/db/queries/install";
import { withWorkspace } from "@/lib/db/with-workspace";
import { relativeTime } from "@/lib/inbox/format";
import { installSnippet } from "@/lib/settings/snippet";

export const metadata: Metadata = { title: "Settings · Ask Desk" };

export default function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-8 p-4 md:p-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-medium text-2xl leading-tight tracking-tight">
          Settings
        </h1>
        <p className="text-muted-foreground text-sm">
          Put the widget on your website and choose where it may load.
        </p>
      </header>
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function appOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function SettingsContent() {
  const teammate = await getTeammate();
  if (!teammate) redirect("/auth/sign-in?redirectTo=%2Fdashboard%2Fsettings");

  const [role, origin, data] = await Promise.all([
    getTeammateRole(teammate.workspaceId),
    appOrigin(),
    withWorkspace(teammate.workspaceId, async (db) => ({
      domains: await listAllowedDomains(db),
      install: await getInstallStatus(db),
    })),
  ]);
  const canEdit = role === "owner";
  const { install } = data;

  return (
    <>
      <Section
        id="install"
        title="Install the widget"
        description="Add this line to your website. The widget starts on Allowed domains only."
      >
        <InstallSnippet
          snippet={installSnippet(origin, teammate.workspaceId)}
        />
        <p className="flex items-center gap-2 text-sm">
          {install.lastSeenAt ? (
            <>
              <CircleCheckIcon aria-hidden className="size-4 text-success" />
              <span>
                Last seen on{" "}
                <span className="font-mono text-[13px]">
                  {install.lastSeenOrigin ?? "your site"}
                </span>{" "}
                <span className="text-muted-foreground">
                  {relativeTime(install.lastSeenAt)} ago
                </span>
              </span>
            </>
          ) : (
            <>
              <CircleDashedIcon
                aria-hidden
                className="size-4 text-muted-foreground"
              />
              <span className="text-muted-foreground">
                Not seen yet. It shows up here the first time the widget loads.
              </span>
            </>
          )}
        </p>
      </Section>

      <Section
        id="domains"
        title="Allowed domains"
        description="The widget only starts on these websites. Anywhere else, it stays hidden."
      >
        <AllowedDomains
          domains={data.domains.map(({ id, domain }) => ({ id, domain }))}
          canEdit={canEdit}
        />
      </Section>
    </>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-6 flex-col gap-4 rounded-[10px] border bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="font-medium text-lg leading-tight">
          {title}
        </h2>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>
      {children}
    </section>
  );
}

function SettingsSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-8">
      <Skeleton className="h-48 rounded-[10px]" />
      <Skeleton className="h-64 rounded-[10px]" />
    </div>
  );
}
