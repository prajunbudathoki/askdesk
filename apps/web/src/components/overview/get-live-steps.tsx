import { cn } from "cn";

const STEPS = [
  { title: "Upload a Document", body: "Teach the Assistant what you know." },
  { title: "Add an Allowed domain", body: "Choose where the widget loads." },
  { title: "Install the snippet", body: "Paste one line on your site." },
] as const;

/** The three steps to go live. None of their pages exist yet: "Coming soon", no links. */
export function GetLiveSteps() {
  return (
    <section
      aria-labelledby="get-live-title"
      className="flex flex-col gap-4 rounded-[10px] border bg-card p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="get-live-title" className="font-medium text-[15px]">
          Get your widget live
        </h2>
        <span className="text-muted-foreground text-xs">0 of 3 done</span>
      </div>
      <ol className="grid gap-2 md:grid-cols-3">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            className={cn(
              "flex items-start gap-3 rounded-lg border border-transparent p-3",
              i === 0 && "border-border bg-secondary",
            )}
          >
            <span
              aria-hidden
              className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] text-muted-foreground tabular-nums"
            >
              {i + 1}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-sm">{step.title}</span>
              <span className="text-muted-foreground text-xs">{step.body}</span>
              <span className="mt-1 w-fit rounded-[5px] border px-1.5 py-px text-[11px] text-muted-foreground">
                Coming soon
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
