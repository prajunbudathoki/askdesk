import type { SetupProgress } from "@/lib/db/queries/setup-progress";

export type SetupStep = {
  key: keyof SetupProgress;
  title: string;
  body: string;
  href: string;
  done: boolean;
};

/** The three steps to go live, in order. */
export function setupSteps(p: SetupProgress): SetupStep[] {
  return [
    {
      key: "documentReady",
      title: "Upload a Document",
      body: "Teach the Assistant what you know.",
      href: "/dashboard/documents",
      done: p.documentReady,
    },
    {
      key: "domainAdded",
      title: "Add an Allowed domain",
      body: "Choose where the widget loads.",
      href: "/dashboard/settings#domains",
      done: p.domainAdded,
    },
    {
      key: "widgetSeen",
      title: "Install the snippet",
      body: "Paste one line on your site.",
      href: "/dashboard/settings#install",
      done: p.widgetSeen,
    },
  ];
}

/** Index of the step to work on next; -1 when everything is done. */
export function currentStep(steps: readonly SetupStep[]): number {
  return steps.findIndex((s) => !s.done);
}
