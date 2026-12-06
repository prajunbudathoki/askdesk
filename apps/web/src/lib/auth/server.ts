import { createNeonAuth } from "@neon/auth/next/server";

function env(name: "NEON_AUTH_BASE_URL" | "NEON_AUTH_COOKIE_SECRET") {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see apps/web/.env.local)`);
  return value;
}

/** Neon-hosted Better Auth. Never call betterAuth() or pass `plugins` here. */
export const auth = createNeonAuth({
  baseUrl: env("NEON_AUTH_BASE_URL"),
  cookies: { secret: env("NEON_AUTH_COOKIE_SECRET") },
});
