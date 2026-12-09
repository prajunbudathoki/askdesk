import type { DB } from "@db/types";
import type { Kysely } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createFixture, dropFixture, rawDb } from "../../../test/db-helpers";
import {
  getWidgetSettings,
  updateWidgetSettings,
} from "./queries/widget-settings";
import { withWorkspace } from "./with-workspace";

let system: Kysely<DB>;
const created: string[] = [];

beforeAll(() => {
  system = rawDb(process.env.SYSTEM_DATABASE_URL);
});
afterAll(async () => {
  await Promise.all(created.map((id) => dropFixture(system, id)));
  await system.destroy();
});

const next = {
  assistantName: "Ledgerly Help",
  accentColor: "#2563eb",
  greeting: "Hey! Ask me about invoices.",
};

it("defaults, saves, and never writes another Workspace", async () => {
  const a = await createFixture(system);
  const b = await createFixture(system);
  created.push(a.workspaceId, b.workspaceId);

  expect(await withWorkspace(a.workspaceId, getWidgetSettings)).toEqual({
    assistantName: "Assistant",
    accentColor: "#ffffff",
    greeting: "Hi there! How can we help you today?",
  });

  expect(
    await withWorkspace(a.workspaceId, (db) =>
      updateWidgetSettings(db, a.workspaceId, next),
    ),
  ).toBe(true);
  expect(await withWorkspace(a.workspaceId, getWidgetSettings)).toEqual(next);

  // Scoped to A, aiming at B: RLS hides B's row, nothing changes.
  expect(
    await withWorkspace(a.workspaceId, (db) =>
      updateWidgetSettings(db, b.workspaceId, next),
    ),
  ).toBe(false);
  expect(
    (await withWorkspace(b.workspaceId, getWidgetSettings))?.assistantName,
  ).toBe("Assistant");
});

it("rejects values the schema would never send", async () => {
  const f = await createFixture(system);
  created.push(f.workspaceId);
  await expect(
    withWorkspace(f.workspaceId, (db) =>
      updateWidgetSettings(db, f.workspaceId, { ...next, accentColor: "red" }),
    ),
  ).rejects.toThrow(/check constraint/);
});
