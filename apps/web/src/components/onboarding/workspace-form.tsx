"use client";

import { useActionState } from "react";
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
import { WORKSPACE_NAME_MAX } from "@/lib/onboarding/schema";

const INITIAL: CreateWorkspaceState = {};

export function WorkspaceForm() {
  const [state, formAction, pending] = useActionState(createWorkspace, INITIAL);
  const invalid = Boolean(state.error);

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
