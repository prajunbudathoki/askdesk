import { cn } from "cn";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { currentStep, type SetupStep } from "@/lib/overview/setup-steps";

/** The three steps to go live. Done steps are ticked; the next one is highlighted. */
export function GetLiveSteps({ steps }: { steps: SetupStep[] }) {
  const current = currentStep(steps);
  const done = steps.filter((s) => s.done).length;
  if (current === -1) return null;

  return (
    <section
      aria-labelledby="get-live-title"
      className="flex flex-col gap-4 rounded-[10px] border bg-card p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="get-live-title" className="font-medium text-[15px]">
          Get your widget live
        </h2>
        <span className="text-muted-foreground text-xs tabular-nums">
          {done} of {steps.length} done
        </span>
      </div>
      <ol className="grid gap-2 md:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.key}>
            <Link
              href={step.href}
              aria-current={i === current ? "step" : undefined}
              className={cn(
                "group flex h-full items-start gap-3 rounded-lg border border-transparent p-3 outline-none transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50",
                i === current && "border-border bg-secondary",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "mt-px flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] tabular-nums",
                  step.done
                    ? "border-success/60 bg-success/15 text-success"
                    : "text-muted-foreground",
                )}
              >
                {step.done ? <CheckIcon className="size-3" /> : i + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  className={cn(
                    "font-medium text-sm",
                    step.done && "text-muted-foreground line-through",
                  )}
                >
                  {step.title}
                  {step.done && <span className="sr-only"> (done)</span>}
                </span>
                <span className="text-muted-foreground text-xs">
                  {step.body}
                </span>
              </span>
              <ChevronRightIcon
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none"
              />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
