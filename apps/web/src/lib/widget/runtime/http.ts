import "server-only";
import { type VisitorClaims, verifyVisitorToken } from "./tokens";

/** Widget API responses are per-Visitor: never cached. */
export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function error(status: number, code: string, message?: string) {
  return json({ error: code, ...(message ? { message } : {}) }, status);
}

/** The verified visitor token from `Authorization: Bearer …`, or null. */
export async function authenticateVisitor(
  request: Request,
): Promise<VisitorClaims | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S{1,4096})$/i.exec(header);
  return match ? verifyVisitorToken(match[1]) : null;
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/** "https://shop.example.com/p" → "https://shop.example.com"; null if absent or opaque. */
export function originOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const { origin } = new URL(url);
    return origin === "null" ? null : origin;
  } catch {
    return null;
  }
}

/** Workspace ids are Neon Auth Organization ids: short, URL-safe. */
export function isPlausibleWorkspaceId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,100}$/.test(id);
}
