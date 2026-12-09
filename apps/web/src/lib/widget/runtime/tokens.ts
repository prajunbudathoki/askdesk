import { errors, jwtVerify, SignJWT } from "jose";
import { z } from "zod";

/**
 * Widget credentials (TECH-STACK §4 Visitors), HS256 with VISITOR_TOKEN_SECRET.
 *
 * - **Embed grant**: minted by /embed after the page's origin matched an
 *   Allowed domain. Short-lived; only exchanged for a visitor token.
 * - **Visitor token**: identifies one Visitor of one Workspace, long-lived,
 *   kept in the iframe's localStorage. Carries the origin it was minted for
 *   so every request can re-check that origin is still allowed.
 */

const ALG = "HS256";
export const GRANT_TTL_SECONDS = 10 * 60;
export const VISITOR_TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;

export type EmbedGrant = { wid: string; origin: string };
export type VisitorClaims = { vid: string; wid: string; origin: string };

const grantClaims = z.object({
  typ: z.literal("grant"),
  wid: z.string().min(1),
  origin: z.string().min(1),
});
const visitorClaims = z.object({
  typ: z.literal("visitor"),
  vid: z.uuid(),
  wid: z.string().min(1),
  origin: z.string().min(1),
});

function key(secret: string): Uint8Array {
  if (secret.length < 32)
    throw new Error("VISITOR_TOKEN_SECRET must be at least 32 characters");
  return new TextEncoder().encode(secret);
}

export function tokenSecret(): string {
  const secret = process.env.VISITOR_TOKEN_SECRET;
  if (!secret)
    throw new Error(
      "VISITOR_TOKEN_SECRET is not set (see apps/web/.env.local)",
    );
  return secret;
}

async function sign(
  claims: Record<string, string>,
  ttlSeconds: number,
  secret: string,
  now: number,
) {
  const iat = Math.floor(now / 1000);
  return new SignJWT(claims)
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt(iat)
    .setExpirationTime(iat + ttlSeconds)
    .sign(key(secret));
}

async function verify<T>(
  token: string,
  schema: z.ZodType<T>,
  secret: string,
  now: number,
): Promise<T | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      algorithms: [ALG],
      currentDate: new Date(now),
    });
    const parsed = schema.safeParse(payload);
    return parsed.success ? parsed.data : null;
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}

export function signGrant(
  grant: EmbedGrant,
  secret = tokenSecret(),
  now = Date.now(),
) {
  return sign({ ...grant, typ: "grant" }, GRANT_TTL_SECONDS, secret, now);
}

export async function verifyGrant(
  token: string,
  secret = tokenSecret(),
  now = Date.now(),
): Promise<EmbedGrant | null> {
  const claims = await verify(token, grantClaims, secret, now);
  return claims ? { wid: claims.wid, origin: claims.origin } : null;
}

export function signVisitorToken(
  claims: VisitorClaims,
  secret = tokenSecret(),
  now = Date.now(),
) {
  return sign(
    { ...claims, typ: "visitor" },
    VISITOR_TOKEN_TTL_SECONDS,
    secret,
    now,
  );
}

export async function verifyVisitorToken(
  token: string,
  secret = tokenSecret(),
  now = Date.now(),
): Promise<VisitorClaims | null> {
  const claims = await verify(token, visitorClaims, secret, now);
  return claims
    ? { vid: claims.vid, wid: claims.wid, origin: claims.origin }
    : null;
}
