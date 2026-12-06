import type * as React from "react";

export function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
}) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-full border bg-card text-muted-foreground [&_svg]:size-5">
        {icon}
      </div>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl leading-[1.2] font-medium tracking-[-0.01em]">
          {title}
        </h1>
        {description ? (
          <p className="text-sm leading-normal text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
    </section>
  );
}
