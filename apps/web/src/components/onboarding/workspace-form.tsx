"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  type CreateWorkspaceState,
  createWorkspace,
} from "@/app/onboarding/workspace/actions";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { AUTH_ERROR_MESSAGES } from "@/lib/auth/error-messages";
import { withActionFallback } from "@/lib/forms/action-fallback";
import { WORKSPACE_NAME_MAX } from "@/lib/onboarding/schema";

const INITIAL: CreateWorkspaceState = {};

const createWorkspaceAction = withActionFallback(
  createWorkspace,
  (err, _prev, formData): CreateWorkspaceState => {
    const raw = formData.get("name");
    const offline =
      err instanceof TypeError ||
      (typeof navigator !== "undefined" && navigator.onLine === false);
    return {
      error: offline
        ? AUTH_ERROR_MESSAGES.network
        : "Couldn't create your Workspace. Please try again.",
      name: typeof raw === "string" ? raw : "",
    };
  },
);

export function WorkspaceForm() {
  const [state, formAction, pending] = useActionState(
    createWorkspaceAction,
    INITIAL,
  );
  const invalid = Boolean(state.error);
  const nameRef = useRef<HTMLInputElement>(null);

  // The input is disabled while submitting, so focus drops; return it on error.
  useEffect(() => {
    if (state.error) nameRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FieldGroup>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl leading-[1.2] font-medium tracking-[-0.01em]">
            Name your Workspace.
          </h1>
          <p className="text-sm text-muted-foreground">
            Your Documents, Conversations and Teammates live here. Most teams
            use their company or product name.
          </p>
        </div>
        <Field data-invalid={invalid || undefined}>
          <FieldLabel htmlFor="workspace-name">Workspace name</FieldLabel>
          <Input
            ref={nameRef}
            id="workspace-name"
            name="name"
            autoComplete="organization"
            autoFocus
            required
            maxLength={WORKSPACE_NAME_MAX}
            defaultValue={state.name}
            key={state.name ?? ""}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "workspace-name-error" : undefined}
            disabled={pending}
            className="h-10"
          />
          <FieldError id="workspace-name-error">{state.error}</FieldError>
        </Field>
        <Field>
          <Button
            type="submit"
            variant="liquid"
            className="h-10 w-full"
            disabled={pending}
            aria-busy={pending || undefined}
          >
            {pending ? "Creating…" : "Create Workspace"}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
}
