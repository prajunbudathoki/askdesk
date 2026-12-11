import { z } from "zod";

export const ALLOWED_DOMAINS_MAX = 20;

/** Always allowed for testing (PRD §6 Widget); never stored. */
export const ALWAYS_ALLOWED = "localhost";

const HOST =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * "https://www.Example.com/pricing" → "www.example.com". Accepts a bare
 * domain or a pasted URL; returns null for anything that isn't a public
 * hostname (IPs, localhost, ports are dropped by URL parsing).
 */
export function normalizeDomain(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  let host: string;
  try {
    host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname;
  } catch {
    return null;
  }
  host = host.replace(/\.$/, "");
  if (host.startsWith("*.")) host = host.slice(2);
  return HOST.test(host) ? host : null;
}

export const domainInputSchema = z
  .string({ error: "Enter a domain." })
  .trim()
  .min(1, { error: "Enter a domain." })
  .max(300, { error: "Enter a valid domain, like example.com." })
  .transform((value, ctx) => {
    const domain = normalizeDomain(value);
    if (
      domain === ALWAYS_ALLOWED ||
      value.trim().toLowerCase().startsWith("localhost")
    ) {
      ctx.addIssue({ code: "custom", message: "localhost is always allowed." });
      return z.NEVER;
    }
    if (!domain) {
      ctx.addIssue({
        code: "custom",
        message: "Enter a valid domain, like example.com.",
      });
      return z.NEVER;
    }
    return domain;
  });

/**
 * Whether a page on `origin` may load the widget: localhost always, otherwise
 * the host equals an Allowed domain or is a subdomain of one; a `www.`
 * domain also allows its bare parent.
 */
export function isOriginAllowed(
  origin: string,
  domains: readonly string[],
): boolean {
  let host: string;
  try {
    host = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (host === ALWAYS_ALLOWED || host === "127.0.0.1" || host === "[::1]")
    return true;
  return domains.some(
    (d) =>
      host === d ||
      host.endsWith(`.${d}`) ||
      // "www.example.com" also allows the bare "example.com" (exact only:
      // stripping "www." blindly could widen "www.co.uk" to all of "co.uk").
      (d.startsWith("www.") && host === d.slice(4)),
  );
}
