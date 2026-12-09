import { describe, expect, it } from "vitest";
import {
  GRANT_TTL_SECONDS,
  signGrant,
  signVisitorToken,
  VISITOR_TOKEN_TTL_SECONDS,
  verifyGrant,
  verifyVisitorToken,
} from "./tokens";

const SECRET = "test-secret-that-is-long-enough-for-hs256!";
const OTHER = "another-secret-that-is-long-enough-for-hs256";
const NOW = Date.UTC(2026, 11, 9, 12);
const grant = { wid: "ws_1", origin: "https://example.com" };
const visitor = {
  vid: "3f1c8a0e-6c1d-4f7e-9a51-2b7d0c1e9f00",
  wid: "ws_1",
  origin: "https://example.com",
};

describe("embed grant", () => {
  it("round-trips", async () => {
    const token = await signGrant(grant, SECRET, NOW);
    expect(await verifyGrant(token, SECRET, NOW)).toEqual(grant);
  });

  it("expires after 10 minutes", async () => {
    const token = await signGrant(grant, SECRET, NOW);
    const later = NOW + (GRANT_TTL_SECONDS + 1) * 1000;
    expect(await verifyGrant(token, SECRET, later)).toBeNull();
  });

  it("rejects another secret, garbage and a visitor token", async () => {
    const token = await signGrant(grant, SECRET, NOW);
    expect(await verifyGrant(token, OTHER, NOW)).toBeNull();
    expect(await verifyGrant("not-a-jwt", SECRET, NOW)).toBeNull();
    const v = await signVisitorToken(visitor, SECRET, NOW);
    expect(await verifyGrant(v, SECRET, NOW)).toBeNull();
  });
});

describe("visitor token", () => {
  it("round-trips and lasts a year", async () => {
    const token = await signVisitorToken(visitor, SECRET, NOW);
    expect(await verifyVisitorToken(token, SECRET, NOW)).toEqual(visitor);
    const almost = NOW + (VISITOR_TOKEN_TTL_SECONDS - 60) * 1000;
    expect(await verifyVisitorToken(token, SECRET, almost)).toEqual(visitor);
    const after = NOW + (VISITOR_TOKEN_TTL_SECONDS + 1) * 1000;
    expect(await verifyVisitorToken(token, SECRET, after)).toBeNull();
  });

  it("rejects a grant (wrong typ)", async () => {
    const g = await signGrant(grant, SECRET, NOW);
    expect(await verifyVisitorToken(g, SECRET, NOW)).toBeNull();
  });

  it("keeps the Workspace it was minted for", async () => {
    const token = await signVisitorToken(visitor, SECRET, NOW);
    const claims = await verifyVisitorToken(token, SECRET, NOW);
    expect(claims?.wid).toBe("ws_1");
    expect(claims?.wid).not.toBe("ws_2");
  });

  it("rejects a tampered payload", async () => {
    const token = await signVisitorToken(visitor, SECRET, NOW);
    const [h, , s] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ ...visitor, wid: "ws_2", typ: "visitor" }),
    ).toString("base64url");
    expect(
      await verifyVisitorToken(`${h}.${forged}.${s}`, SECRET, NOW),
    ).toBeNull();
  });

  it("refuses a short secret", async () => {
    await expect(signVisitorToken(visitor, "short", NOW)).rejects.toThrow();
  });
});
