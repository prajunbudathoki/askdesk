/** "Visitor 4821" (GLOSSARY: Visitors show as a generated label). */
export function visitorLabel(labelNumber: number): string {
  return `Visitor ${labelNumber}`;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Compact age for list rows: "now", "5m", "3h", "2d", then "Mar 4". */
export function relativeTime(date: Date, now: Date = new Date()): string {
  const seconds = Math.max(0, (now.getTime() - date.getTime()) / 1000);
  if (seconds < MINUTE) return "now";
  if (seconds < HOUR) return `${Math.floor(seconds / MINUTE)}m`;
  if (seconds < DAY) return `${Math.floor(seconds / HOUR)}h`;
  if (seconds < 7 * DAY) return `${Math.floor(seconds / DAY)}d`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}

/** A duration for metrics: "45s", "4m 12s", "1h 5m", "2d 3h". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < MINUTE) return `${s}s`;
  if (s < HOUR) {
    const rest = s % MINUTE;
    return rest ? `${Math.floor(s / MINUTE)}m ${rest}s` : `${s / MINUTE}m`;
  }
  if (s < DAY) {
    const rest = Math.floor((s % HOUR) / MINUTE);
    return rest
      ? `${Math.floor(s / HOUR)}h ${rest}m`
      : `${Math.floor(s / HOUR)}h`;
  }
  const rest = Math.floor((s % DAY) / HOUR);
  return rest ? `${Math.floor(s / DAY)}d ${rest}h` : `${Math.floor(s / DAY)}d`;
}

/** Full timestamp for details and tooltips. */
export function formatDateTime(date: Date): string {
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
