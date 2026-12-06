import { Suspense } from "react";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { DashboardShellSkeleton } from "@/components/dashboard/dashboard-shell";

export default function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <DashboardGate>{children}</DashboardGate>
    </Suspense>
  );
}
