/** Share (0–1) of Conversations closed with no Teammate reply; null with nothing closed. */
export function aiResolvedShare(
  closedCount: number,
  aiResolvedCount: number,
): number | null {
  if (closedCount <= 0) return null;
  return Math.min(1, Math.max(0, aiResolvedCount / closedCount));
}

/** Median of `values` (mean of the middle two for an even count); null when empty. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid] as number;
  return sorted.length % 2 ? hi : ((sorted[mid - 1] as number) + hi) / 2;
}

/** "83%" for a 0–1 share. */
export function formatShare(share: number): string {
  return `${Math.round(share * 100)}%`;
}
