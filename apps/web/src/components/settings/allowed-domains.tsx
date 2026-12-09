"use client";

import { GlobeIcon, LockIcon, XIcon } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import {
  addDomainAction,
  removeDomainAction,
} from "@/app/dashboard/settings/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ALLOWED_DOMAINS_MAX } from "@/lib/settings/domains";

type Domain = { id: string; domain: string };

/** Allowed domains list. Add and remove are Owner-only. */
export function AllowedDomains({
  domains,
  canEdit,
}: {
  domains: Domain[];
  canEdit: boolean;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const full = domains.length >= ALLOWED_DOMAINS_MAX;

  function add(event: React.FormEvent) {
    event.preventDefault();
    if (pending || !value.trim()) return;
    startTransition(async () => {
      const result = await addDomainAction(value).catch(() => ({
        ok: false as const,
        error: "Couldn't save. Check your connection and try again.",
      }));
      if (result.ok) {
        setValue("");
        setError(null);
        inputRef.current?.focus();
      } else {
        setError(result.error);
      }
    });
  }

  function remove(id: string) {
    setRemoving(id);
    startTransition(async () => {
      const result = await removeDomainAction(id).catch(() => ({
        ok: false as const,
        error: "Couldn't remove it. Try again.",
      }));
      if (!result.ok) setError(result.error);
      setRemoving(null);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y rounded-md border">
        <li className="flex items-center gap-3 px-4 py-2.5">
          <GlobeIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span className="flex-1 truncate font-mono text-[13px]">
            localhost
          </span>
          <span className="text-muted-foreground text-xs">Always allowed</span>
        </li>
        {domains.map((d) => (
          <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
            <GlobeIcon
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span
              className="flex-1 truncate font-mono text-[13px]"
              title={d.domain}
            >
              {d.domain}
              <span className="font-sans text-muted-foreground">
                {" "}
                and subdomains
              </span>
            </span>
            {canEdit && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => remove(d.id)}
                disabled={removing === d.id}
                aria-label={`Remove ${d.domain}`}
              >
                <XIcon aria-hidden />
              </Button>
            )}
          </li>
        ))}
      </ul>

      {canEdit ? (
        <form onSubmit={add} className="flex flex-col gap-2" noValidate>
          <label htmlFor={inputId} className="sr-only">
            Domain
          </label>
          <div className="flex gap-2">
            <Input
              ref={inputRef}
              id={inputId}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              placeholder="example.com"
              autoComplete="off"
              spellCheck={false}
              inputMode="url"
              disabled={full}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${inputId}-hint`}
              className="font-mono text-[13px]"
            />
            <Button
              type="submit"
              variant="glass"
              disabled={pending || full || !value.trim()}
            >
              {pending && !removing ? "Adding…" : "Add domain"}
            </Button>
          </div>
          <p
            id={`${inputId}-hint`}
            role={error ? "alert" : undefined}
            className={
              error
                ? "text-destructive text-xs"
                : "text-muted-foreground text-xs"
            }
          >
            {error ??
              (full
                ? `You've reached the limit of ${ALLOWED_DOMAINS_MAX} domains.`
                : "Paste a domain or any URL from the site. Subdomains are included.")}
          </p>
        </form>
      ) : (
        <p className="flex items-center gap-2 text-muted-foreground text-sm">
          <LockIcon aria-hidden className="size-4" />
          Only the Owner can change Allowed domains.
        </p>
      )}
    </div>
  );
}
