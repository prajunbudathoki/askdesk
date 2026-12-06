import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard · Ask Desk",
};

export default function DashboardPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center p-8">
      <h1 className="text-3xl font-semibold tracking-tight">
        Hello from the dashboard
      </h1>
    </main>
  );
}
