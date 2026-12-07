/**
 * Development seed: ~15 realistic Conversations per Workspace about a
 * fictional invoicing SaaS ("Ledgerly").
 *
 *   pnpm db:seed                 # every Workspace on the Development branch
 *   pnpm db:seed <workspaceId>  # one Workspace
 *
 * Refuses to run unless SYSTEM_DATABASE_URL points at the Development branch.
 * Reads Teammates from neon_auth (read-only) through the branch owner's
 * connection string, fetched with the `neon` CLI. Seeded Visitors have ids
 * starting with SEED_PREFIX; re-running deletes only those (cascading to their
 * Conversations and messages) and inserts fresh ones.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Pool } from "@neondatabase/serverless";
import { Kysely, PostgresDialect, type PostgresPool } from "kysely";
import type { DB } from "./types.ts";

const PROJECT_ID = "divine-resonance-21981691";
const DEV_BRANCH_ID = "br-jolly-cherry-beay787d";
const SEED_PREFIX = "5eed5eed-";

type State = "ai_answering" | "waiting" | "human" | "closed";
type Source = { documentName: string; excerpt: string; deleted?: boolean };
type Event =
  | { at: number; from: "visitor"; body: string }
  | {
      at: number;
      from: "assistant";
      body: string;
      sources?: Source[];
      rating?: "up" | "down";
    }
  | { at: number; from: "teammate"; body: string }
  | { at: number; from: "handoff" }
  | { at: number; from: "close" };

type Script = {
  state: State;
  /** Index into VISITORS; several Conversations can share a Visitor. */
  visitor: number;
  /** Minutes ago the Conversation started; event `at` is minutes after that. */
  startedAgo: number;
  events: Event[];
};

const VISITORS = [
  {
    url: "https://ledgerly.example/pricing",
    browser: "Chrome 131",
    os: "macOS",
  },
  {
    url: "https://ledgerly.example/docs/invoices/recurring-invoices-and-automatic-reminders?utm_source=newsletter&utm_campaign=december-product-update",
    browser: "Safari 18",
    os: "iOS",
  },
  {
    url: "https://ledgerly.example/app/settings/billing",
    browser: "Firefox 133",
    os: "Windows",
  },
  {
    url: "https://ledgerly.example/integrations/stripe",
    browser: "Edge 131",
    os: "Windows",
  },
  { url: "https://ledgerly.example/", browser: "Chrome 131", os: "Android" },
  {
    url: "https://ledgerly.example/app/invoices/new",
    browser: "Chrome 130",
    os: "Linux",
  },
  {
    url: "https://ledgerly.example/docs/taxes",
    browser: "Safari 18",
    os: "macOS",
  },
  {
    url: "https://ledgerly.example/app/clients",
    browser: "Chrome 131",
    os: "ChromeOS",
  },
  {
    url: "https://ledgerly.example/blog/getting-paid-faster",
    browser: "Firefox 133",
    os: "macOS",
  },
  {
    url: "https://ledgerly.example/app/reports",
    browser: "Chrome 131",
    os: "Windows",
  },
];

const DOC = {
  recurring: "Recurring invoices.md",
  refunds: "Refund policy.pdf",
  stripe: "Connecting Stripe.docx",
  taxes: "Sales tax and VAT.md",
  export: "Exporting your data.txt",
  plans: "Plans and limits.pdf",
};

const HANDOFF_LINE = "A teammate will reply here soon.";

const SCRIPTS: Script[] = [
  // Waiting: varied wait times.
  {
    state: "waiting",
    visitor: 0,
    startedAgo: 6,
    events: [
      {
        at: 0,
        from: "visitor",
        body: "Can I get a discount if I pay annually for 12 seats?",
      },
      { at: 1, from: "handoff" },
      { at: 1, from: "assistant", body: HANDOFF_LINE },
      {
        at: 3,
        from: "visitor",
        body: "Ok, I'll wait. We'd like to start this week if possible.",
      },
    ],
  },
  {
    state: "waiting",
    visitor: 1,
    startedAgo: 31,
    events: [
      {
        at: 0,
        from: "visitor",
        body: "How do I stop a recurring invoice from going out tomorrow?",
      },
      {
        at: 1,
        from: "assistant",
        body: "Open the recurring invoice, choose **Pause schedule**, and confirm. Paused invoices keep their history and you can resume them any time.",
        sources: [
          {
            documentName: DOC.recurring,
            excerpt:
              "To pause a schedule, open the recurring invoice and select Pause schedule. No further invoices are generated until you resume it.",
          },
        ],
        rating: "down",
      },
      {
        at: 4,
        from: "visitor",
        body: "I don't see that button. I'm on the phone app. I want to talk to a person please",
      },
      { at: 4, from: "handoff" },
      { at: 4, from: "assistant", body: HANDOFF_LINE },
    ],
  },
  {
    state: "waiting",
    visitor: 2,
    startedAgo: 95,
    events: [
      {
        at: 0,
        from: "visitor",
        body: "We were charged twice this month. Invoice numbers INV-20931 and INV-20932, same amount, same day. Can someone look into it and refund the duplicate? This is urgent for our accounting close which happens on Friday, and our controller has asked me to get a written confirmation that the second charge will be reversed, including the expected date the money will be back on the card ending 4242.",
      },
      { at: 1, from: "handoff" },
      { at: 1, from: "assistant", body: HANDOFF_LINE },
    ],
  },
  {
    state: "waiting",
    visitor: 3,
    startedAgo: 320,
    events: [
      {
        at: 0,
        from: "visitor",
        body: "Stripe payouts stopped syncing yesterday",
      },
      {
        at: 1,
        from: "assistant",
        body: "Try reconnecting: Settings → Integrations → Stripe → Reconnect. Syncing resumes within a few minutes and back-fills missed payouts.",
        sources: [
          {
            documentName: DOC.stripe,
            excerpt:
              "If payouts stop appearing, reconnect the integration. Ledgerly back-fills the last 30 days of payouts after reconnecting.",
          },
        ],
      },
      {
        at: 15,
        from: "visitor",
        body: "Did that, still nothing. Error says 'account restricted'.",
      },
      { at: 15, from: "handoff" },
      { at: 15, from: "assistant", body: HANDOFF_LINE },
    ],
  },
  // AI answering.
  {
    state: "ai_answering",
    visitor: 4,
    startedAgo: 3,
    events: [
      {
        at: 0,
        from: "visitor",
        body: "Does Ledgerly handle VAT for EU customers?",
      },
      {
        at: 0,
        from: "assistant",
        body: "Yes. Add each client's VAT number and country, and Ledgerly applies the right rate, including reverse charge for B2B customers in other EU countries.",
        sources: [
          {
            documentName: DOC.taxes,
            excerpt:
              "For B2B sales to another EU member state with a valid VAT number, Ledgerly applies the reverse-charge mechanism and notes it on the invoice.",
          },
          {
            documentName: "VAT FAQ (old).md",
            excerpt: "Reverse charge is applied automatically when…",
            deleted: true,
          },
        ],
        rating: "up",
      },
    ],
  },
  {
    state: "ai_answering",
    visitor: 5,
    startedAgo: 12,
    events: [
      { at: 0, from: "visitor", body: "hi" },
      {
        at: 0,
        from: "assistant",
        body: "Hi! I can help with invoices, payments and your Ledgerly account. What can I do for you?",
      },
      {
        at: 2,
        from: "visitor",
        body: "how many clients can I have on the starter plan",
      },
      {
        at: 2,
        from: "assistant",
        body: "The Starter plan includes up to 25 active clients. Archived clients don't count toward the limit.",
        sources: [
          {
            documentName: DOC.plans,
            excerpt:
              "Starter: 25 active clients, 1 user, unlimited invoices. Archived clients do not count toward plan limits.",
          },
        ],
      },
    ],
  },
  {
    state: "ai_answering",
    visitor: 6,
    startedAgo: 48,
    events: [
      { at: 0, from: "visitor", body: "Can I export all my invoices as CSV?" },
      {
        at: 1,
        from: "assistant",
        body: "Yes: Reports → Export → Invoices (CSV). You can filter by date range first.",
        sources: [
          {
            documentName: DOC.export,
            excerpt:
              "Reports > Export lets you download invoices, payments and clients as CSV, filtered by date range.",
          },
        ],
        rating: "up",
      },
    ],
  },
  // Human: a Teammate took over.
  {
    state: "human",
    visitor: 7,
    startedAgo: 70,
    events: [
      {
        at: 0,
        from: "visitor",
        body: "I need to change the legal name on all my past invoices",
      },
      { at: 1, from: "handoff" },
      { at: 1, from: "assistant", body: HANDOFF_LINE },
      {
        at: 9,
        from: "teammate",
        body: "Hi! Past invoices are locked once sent, but I can re-issue them with the new name. How many are there roughly?",
      },
      { at: 14, from: "visitor", body: "About 40 from this year." },
    ],
  },
  {
    state: "human",
    visitor: 8,
    startedAgo: 200,
    events: [
      {
        at: 0,
        from: "visitor",
        body: "Is there a way to send reminders automatically when an invoice is overdue?",
      },
      {
        at: 0,
        from: "assistant",
        body: "Yes. Turn on **Automatic reminders** under Settings → Reminders and choose when they go out (for example 3, 7 and 14 days after the due date).",
        sources: [
          {
            documentName: DOC.recurring,
            excerpt:
              "Automatic reminders are sent on the schedule you choose after an invoice's due date.",
          },
        ],
        rating: "up",
      },
      {
        at: 30,
        from: "visitor",
        body: "Great. Can the reminder be in French for some clients?",
      },
      { at: 31, from: "handoff" },
      { at: 31, from: "assistant", body: HANDOFF_LINE },
      {
        at: 52,
        from: "teammate",
        body: "Yes. Set the client's language to French on their profile and reminders go out in French.",
      },
    ],
  },
  {
    state: "human",
    visitor: 0,
    startedAgo: 1500,
    events: [
      { at: 0, from: "visitor", body: "What's included in the Team plan?" },
      { at: 2, from: "handoff" },
      { at: 2, from: "assistant", body: HANDOFF_LINE },
      {
        at: 40,
        from: "teammate",
        body: "Team includes 5 users, unlimited clients and priority support. Want me to set up a trial?",
      },
    ],
  },
  // Closed, AI-resolved (no Teammate message).
  {
    state: "closed",
    visitor: 9,
    startedAgo: 600,
    events: [
      { at: 0, from: "visitor", body: "How do I add my logo to invoices?" },
      {
        at: 0,
        from: "assistant",
        body: "Go to Settings → Branding and upload a PNG or SVG. It appears on every new invoice.",
        sources: [
          {
            documentName: "Branding.md",
            excerpt: "Upload a PNG or SVG logo under Settings > Branding.",
          },
        ],
        rating: "up",
      },
      { at: 2, from: "visitor", body: "Perfect, thanks!" },
      { at: 60, from: "close" },
    ],
  },
  {
    state: "closed",
    visitor: 4,
    startedAgo: 2900,
    events: [
      { at: 0, from: "visitor", body: "do you have a refund policy" },
      {
        at: 0,
        from: "assistant",
        body: "Yes: you can cancel any time, and annual plans are refunded pro rata within the first 30 days.",
        sources: [
          {
            documentName: DOC.refunds,
            excerpt:
              "Annual subscriptions cancelled within 30 days are refunded pro rata.",
          },
        ],
      },
      { at: 1440, from: "close" },
    ],
  },
  {
    state: "closed",
    visitor: 1,
    startedAgo: 14000,
    events: [
      { at: 0, from: "visitor", body: "Can clients pay by bank transfer?" },
      {
        at: 0,
        from: "assistant",
        body: "Yes. Add your bank details under Settings → Payments and they're printed on each invoice.",
        sources: [
          {
            documentName: DOC.stripe,
            excerpt:
              "Bank transfer details can be shown on invoices alongside card payments.",
          },
        ],
        rating: "down",
      },
      { at: 1440, from: "close" },
    ],
  },
  // Closed, handled by a Teammate.
  {
    state: "closed",
    visitor: 2,
    startedAgo: 4300,
    events: [
      {
        at: 0,
        from: "visitor",
        body: "Our accountant needs read-only access. Possible?",
      },
      { at: 1, from: "handoff" },
      { at: 1, from: "assistant", body: HANDOFF_LINE },
      {
        at: 7,
        from: "teammate",
        body: "Yes! Invite them from Settings → Users and pick the Accountant role. It's read-only.",
      },
      { at: 12, from: "visitor", body: "Done, thank you" },
      { at: 15, from: "close" },
    ],
  },
  {
    state: "closed",
    visitor: 3,
    startedAgo: 7000,
    events: [
      { at: 0, from: "visitor", body: "I want to delete my account" },
      { at: 0, from: "handoff" },
      { at: 0, from: "assistant", body: HANDOFF_LINE },
      {
        at: 25,
        from: "teammate",
        body: "Sorry to see you go. I've started the deletion. You'll get a confirmation email within 24 hours.",
      },
      { at: 30, from: "close" },
    ],
  },
];

function seedId(): string {
  const hex = randomBytes(12).toString("hex");
  return `${SEED_PREFIX}${hex.slice(0, 4)}-4${hex.slice(5, 8)}-8${hex.slice(9, 12)}-${hex.slice(12, 24)}`;
}

function db(url: string) {
  const pool = new Pool({ connectionString: url });
  return new Kysely<DB>({
    dialect: new PostgresDialect({ pool: pool as unknown as PostgresPool }),
  });
}

function endpointId(url: string): string {
  return new URL(url).hostname.split(".")[0]?.replace(/-pooler$/, "") ?? "";
}

function ownerUrl(): string {
  return execFileSync(
    "neon",
    [
      "connection-string",
      DEV_BRANCH_ID,
      "--project-id",
      PROJECT_ID,
      "--role-name",
      "neondb_owner",
      "--database-name",
      "neondb",
    ],
    { encoding: "utf8" },
  ).trim();
}

type Member = { userId: string; name: string };

async function main() {
  const systemUrl = process.env.SYSTEM_DATABASE_URL;
  if (!systemUrl) throw new Error("SYSTEM_DATABASE_URL is not set");
  const owner = ownerUrl();
  if (endpointId(owner) !== endpointId(systemUrl)) {
    throw new Error(
      `Refusing to seed: SYSTEM_DATABASE_URL is not the Development branch (${DEV_BRANCH_ID}).`,
    );
  }

  const auth = db(owner);
  const system = db(systemUrl);
  try {
    // Read-only: Workspaces (Organizations) and their Teammates.
    const target = process.argv[2];
    const orgs = (await auth
      .selectFrom("neon_auth.organization" as never)
      .select(["id", "name"] as never)
      .execute()) as unknown as { id: string; name: string }[];
    const members = (await auth
      .selectFrom("neon_auth.member as m" as never)
      .innerJoin(
        "neon_auth.user as u" as never,
        "u.id" as never,
        "m.userId" as never,
      )
      .select([
        "m.organizationId as orgId",
        "m.userId as userId",
        "u.name as name",
        "m.role as role",
      ] as never)
      .execute()) as unknown as {
      orgId: string;
      userId: string;
      name: string;
      role: string;
    }[];

    const workspaces = orgs
      .map((o) => ({ id: String(o.id), name: o.name }))
      .filter((o) => !target || o.id === target);
    if (target && workspaces.length === 0)
      throw new Error(`No Workspace ${target}`);

    for (const ws of workspaces) {
      const teammates: Member[] = members
        .filter((m) => String(m.orgId) === ws.id)
        .sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : 0))
        .map((m) => ({ userId: String(m.userId), name: m.name || "Teammate" }));
      await seedWorkspace(system, ws, teammates);
    }
  } finally {
    await Promise.all([auth.destroy(), system.destroy()]);
  }
}

async function seedWorkspace(
  system: Kysely<DB>,
  ws: { id: string; name: string },
  teammates: Member[],
) {
  const now = Date.now();
  const minutesAgo = (m: number) => new Date(now - m * 60_000);

  await system.transaction().execute(async (trx) => {
    await trx
      .insertInto("workspaces")
      .values(ws)
      .onConflict((oc) => oc.column("id").doNothing())
      .execute();
    const removed = await trx
      .deleteFrom("visitors")
      .where("workspace_id", "=", ws.id)
      .where((eb) => eb.cast("id", "text"), "like", `${SEED_PREFIX}%`)
      .executeTakeFirst();

    const visitorIds = VISITORS.map(() => seedId());
    const firstSeen = VISITORS.map((_, i) =>
      Math.max(
        ...SCRIPTS.filter((s) => s.visitor === i).map((s) => s.startedAgo),
        1,
      ),
    );
    await trx
      .insertInto("visitors")
      .values(
        VISITORS.map((v, i) => ({
          id: visitorIds[i] as string,
          workspace_id: ws.id,
          label_number: 1000 + Math.floor(Math.random() * 9000),
          first_seen_at: minutesAgo((firstSeen[i] as number) + 2),
          last_seen_at: minutesAgo(
            Math.min(
              ...SCRIPTS.filter((s) => s.visitor === i).map(
                (s) => s.startedAgo - (s.events.at(-1)?.at ?? 0),
              ),
              firstSeen[i] as number,
            ),
          ),
          last_page_url: v.url,
          browser: v.browser,
          os: v.os,
        })),
      )
      .execute();

    let count = 0;
    for (const [index, script] of SCRIPTS.entries()) {
      const needsTeammate = script.events.some((e) => e.from === "teammate");
      // Alternate Teammates when the Workspace has several.
      const teammate = needsTeammate
        ? teammates[index % Math.max(teammates.length, 1)]
        : undefined;
      if (needsTeammate && !teammate) continue; // no members: skip Teammate scripts

      const at = (e: Event) => minutesAgo(script.startedAgo - e.at);
      const handoff = script.events.find((e) => e.from === "handoff");
      const close = script.events.find((e) => e.from === "close");
      const last = script.events.at(-1) as Event;
      const conversationId = seedId();

      await trx
        .insertInto("conversations")
        .values({
          id: conversationId,
          workspace_id: ws.id,
          visitor_id: visitorIds[script.visitor] as string,
          state: script.state,
          handling_teammate_id: teammate?.userId ?? null,
          handling_teammate_name: teammate?.name ?? null,
          handed_off_at: handoff ? at(handoff) : null,
          closed_at: close ? at(close) : null,
          created_at: minutesAgo(script.startedAgo),
          last_message_at: at(last),
        })
        .execute();

      const rows = script.events.flatMap((e, i) => {
        // Seconds of offset keep same-minute events in script order.
        const createdAt = new Date(at(e).getTime() + i * 1000);
        const base = {
          workspace_id: ws.id,
          conversation_id: conversationId,
          created_at: createdAt,
        };
        switch (e.from) {
          case "visitor":
            return [{ ...base, sender: "visitor", body: e.body }];
          case "assistant":
            return [
              {
                ...base,
                sender: "assistant",
                body: e.body,
                sources: e.sources ? JSON.stringify(e.sources) : null,
                rating: e.rating ?? null,
              },
            ];
          case "teammate": {
            const tookOver = !script.events
              .slice(0, i)
              .some((p) => p.from === "teammate");
            const reply = {
              ...base,
              sender: "teammate",
              teammate_id: teammate?.userId ?? null,
              teammate_name: teammate?.name ?? null,
              body: e.body,
            };
            return tookOver
              ? [
                  {
                    ...base,
                    created_at: new Date(createdAt.getTime() - 500),
                    sender: "system",
                    body: `${teammate?.name} took over`,
                  },
                  reply,
                ]
              : [reply];
          }
          case "handoff":
            return [
              { ...base, sender: "system", body: "Handed off to a Teammate" },
            ];
          case "close":
            return [
              {
                ...base,
                sender: "system",
                body: script.events.some((p) => p.from === "teammate")
                  ? `Closed by ${teammate?.name}`
                  : "Closed",
              },
            ];
        }
        return [];
      });
      await trx.insertInto("messages").values(rows).execute();
      count++;
    }
    console.log(
      `${ws.name} (${ws.id}): replaced ${Number(removed.numDeletedRows)} seeded Visitors, inserted ${count} Conversations${teammates.length ? "" : " (no Teammates: skipped Teammate Conversations)"}.`,
    );
  });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
