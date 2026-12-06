import { LayoutDashboardIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/dashboard/empty-state";

export const metadata: Metadata = {
  title: "Overview · Ask Desk",
};

export default function OverviewPage() {
  return (
    <EmptyState
      icon={<LayoutDashboardIcon />}
      title="Your Workspace is ready."
      description="Documents and the chat widget come next."
    />
  );
}
