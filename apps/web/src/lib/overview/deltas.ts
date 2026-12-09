export type Delta = { text: string; tone: "good" | "bad" | "flat" } | null;

/** Percentage-point change in a 0–1 share; higher is better. Null without both weeks. */
export function shareDelta(now: number | null, before: number | null): Delta {
  if (now === null || before === null) return null;
  const pts = Math.round((now - before) * 100);
  if (pts === 0) return { text: "No change vs last week", tone: "flat" };
  return {
    text: `${pts > 0 ? "+" : "−"}${Math.abs(pts)} pts vs last week`,
    tone: pts > 0 ? "good" : "bad",
  };
}

/** Relative change in seconds; lower is better. Under 5% counts as no change. */
export function durationDelta(
  now: number | null,
  before: number | null,
): Delta {
  if (now === null || before === null || before <= 0) return null;
  const ratio = (now - before) / before;
  if (Math.abs(ratio) < 0.05) {
    return { text: "No change vs last week", tone: "flat" };
  }
  const pct = Math.round(Math.abs(ratio) * 100);
  return ratio < 0
    ? { text: `${pct}% faster than last week`, tone: "good" }
    : { text: `${pct}% slower than last week`, tone: "bad" };
}

/** "86% helpful" from 👍/👎 counts; null with no ratings. */
export function helpfulShare(up: number, down: number): number | null {
  const total = up + down;
  return total === 0 ? null : up / total;
}
