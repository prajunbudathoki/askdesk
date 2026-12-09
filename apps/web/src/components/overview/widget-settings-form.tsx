"use client";

import { cn } from "cn";
import { CheckIcon, LockIcon } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { saveWidgetSettings } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ACCENTS,
  ASSISTANT_NAME_MAX,
  accentDescription,
  accentTextColor,
  GREETING_MAX,
  type WidgetSettings,
} from "@/lib/widget/settings";
import { type PreviewMode, WidgetPreview } from "./widget-preview";

type FieldErrors = Partial<Record<keyof WidgetSettings, string>>;
type Status =
  | { kind: "idle" }
  | { kind: "saved" }
  | { kind: "error"; message: string };

/** Appearance settings with a live preview. Saving is Owner-only. */
export function WidgetSettingsForm({
  initial,
  canEdit,
}: {
  initial: WidgetSettings;
  canEdit: boolean;
}) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [mode, setMode] = useState<PreviewMode>("new");
  const [pending, startTransition] = useTransition();
  const ids = { name: useId(), greeting: useId(), accent: useId() };

  const dirty =
    draft.assistantName !== saved.assistantName ||
    draft.accentColor !== saved.accentColor ||
    draft.greeting !== saved.greeting;

  function update<K extends keyof WidgetSettings>(
    key: K,
    value: WidgetSettings[K],
  ) {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setStatus({ kind: "idle" });
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canEdit || !dirty || pending) return;
    startTransition(async () => {
      const result = await saveWidgetSettings(draft).catch(() => null);
      if (!result) {
        setStatus({
          kind: "error",
          message: "Couldn't save. Check your connection and try again.",
        });
      } else if (result.ok) {
        setSaved(result.settings);
        setDraft(result.settings);
        setStatus({ kind: "saved" });
      } else {
        setErrors(result.fieldErrors ?? {});
        setStatus({ kind: "error", message: result.error });
      }
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section
        aria-labelledby="appearance-title"
        className="flex min-w-0 flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <h2
            id="appearance-title"
            className="font-medium text-lg leading-tight"
          >
            Appearance
          </h2>
          <p className="text-muted-foreground text-sm">
            How the widget looks on your website.
          </p>
        </div>

        {!canEdit && (
          <p className="flex items-center gap-2 rounded-[10px] border bg-card px-4 py-3 text-muted-foreground text-sm">
            <LockIcon aria-hidden className="size-4 shrink-0" />
            Only the Owner can change widget settings.
          </p>
        )}

        <form
          onSubmit={onSubmit}
          className="overflow-hidden rounded-[10px] border bg-card"
          noValidate
        >
          <fieldset disabled={!canEdit} className="divide-y">
            <Row
              label="Assistant name"
              htmlFor={ids.name}
              description="Shown at the top of the widget and next to the Assistant's replies."
            >
              <Input
                id={ids.name}
                value={draft.assistantName}
                maxLength={ASSISTANT_NAME_MAX}
                onChange={(e) => update("assistantName", e.target.value)}
                aria-invalid={errors.assistantName ? true : undefined}
                aria-describedby={
                  errors.assistantName ? `${ids.name}-error` : undefined
                }
                autoComplete="off"
              />
              <FieldError
                id={`${ids.name}-error`}
                message={errors.assistantName}
              />
            </Row>

            <Row
              label="Accent color"
              labelId={ids.accent}
              description="Used for the header, the launcher and the Visitor's messages."
            >
              <div
                role="radiogroup"
                aria-labelledby={ids.accent}
                className="flex flex-wrap gap-2.5"
              >
                {ACCENTS.map((accent) => {
                  const selected = draft.accentColor === accent.hex;
                  return (
                    // biome-ignore lint/a11y/useSemanticElements: a swatch row reads better as buttons with radio semantics
                    <button
                      key={accent.hex}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={accent.name}
                      title={accent.name}
                      onClick={() => update("accentColor", accent.hex)}
                      className={cn(
                        "flex size-8 items-center justify-center rounded-full border border-white/20 outline-none transition-shadow focus-visible:ring-[3px] focus-visible:ring-ring disabled:cursor-not-allowed",
                        selected &&
                          "ring-2 ring-white ring-offset-2 ring-offset-card",
                      )}
                      style={{ backgroundColor: accent.hex }}
                    >
                      {selected && (
                        <CheckIcon
                          aria-hidden
                          className="size-4"
                          style={{ color: accentTextColor(accent.hex) }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-muted-foreground text-xs">
                {accentDescription(draft.accentColor)}
              </p>
            </Row>

            <Row
              label="Greeting"
              htmlFor={ids.greeting}
              description="The first message a new Visitor sees."
            >
              <Textarea
                id={ids.greeting}
                value={draft.greeting}
                maxLength={GREETING_MAX}
                rows={3}
                onChange={(e) => update("greeting", e.target.value)}
                aria-invalid={errors.greeting ? true : undefined}
                aria-describedby={
                  errors.greeting
                    ? `${ids.greeting}-error`
                    : `${ids.greeting}-count`
                }
                className="resize-none"
              />
              <div className="flex justify-between gap-3">
                <FieldError
                  id={`${ids.greeting}-error`}
                  message={errors.greeting}
                />
                <span
                  id={`${ids.greeting}-count`}
                  className="ml-auto text-muted-foreground text-xs tabular-nums"
                >
                  {draft.greeting.length}/{GREETING_MAX}
                </span>
              </div>
            </Row>
          </fieldset>

          {canEdit && (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t bg-background/40 px-5 py-3">
              <p aria-live="polite" className="mr-auto text-sm">
                {status.kind === "saved" && (
                  <span className="flex items-center gap-1.5 text-success">
                    <CheckIcon aria-hidden className="size-4" /> Saved.
                  </span>
                )}
                {status.kind === "error" && (
                  <span role="alert" className="text-destructive">
                    {status.message}
                  </span>
                )}
                {status.kind === "idle" && dirty && (
                  <span className="text-muted-foreground">
                    Unsaved changes.
                  </span>
                )}
              </p>
              <Button
                type="button"
                variant="ghost"
                disabled={!dirty || pending}
                onClick={() => {
                  setDraft(saved);
                  setErrors({});
                  setStatus({ kind: "idle" });
                }}
              >
                Discard
              </Button>
              <Button
                type="submit"
                variant="liquid"
                disabled={!dirty || pending}
              >
                {pending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          )}
        </form>
      </section>

      <section
        aria-labelledby="preview-title"
        className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="preview-title" className="font-medium text-lg leading-tight">
            Preview
          </h2>
          <fieldset
            aria-label="Preview state"
            className="m-0 flex min-w-0 rounded-[7px] border p-0.5"
          >
            {(
              [
                ["new", "New Visitor"],
                ["conversation", "After a message"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  "rounded-[5px] px-2.5 py-1 text-xs outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  mode === value
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </fieldset>
        </div>
        <WidgetPreview settings={draft} mode={mode} />
      </section>
    </div>
  );
}

function Row({
  label,
  description,
  htmlFor,
  labelId,
  children,
}: {
  label: string;
  description: string;
  htmlFor?: string;
  labelId?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-3 px-5 py-4 md:grid-cols-[200px_minmax(0,1fr)] md:gap-6">
      <div className="flex flex-col gap-1">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="font-medium text-sm">
            {label}
          </label>
        ) : (
          <span id={labelId} className="font-medium text-sm">
            {label}
          </span>
        )}
        <span className="text-muted-foreground text-xs leading-relaxed">
          {description}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-2">{children}</div>
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-destructive text-xs">
      {message}
    </p>
  );
}
