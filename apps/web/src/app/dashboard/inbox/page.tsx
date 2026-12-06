import { InboxIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/dashboard/empty-state";

export const metadata: Metadata = {
  title: "Inbox · Ask Desk",
};

export default function InboxPage() {
  return <EmptyState icon={<InboxIcon />} title="No Conversations yet." />;
}
