import { describe, expect, it } from "vitest";
import { isNextControlFlowError, withActionFallback } from "./action-fallback";

describe("isNextControlFlowError", () => {
  it("matches redirect and http-fallback digests", () => {
    expect(
      isNextControlFlowError({ digest: "NEXT_REDIRECT;replace;/x;307;" }),
    ).toBe(true);
    expect(
      isNextControlFlowError({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" }),
    ).toBe(true);
  });
  it("ignores ordinary errors", () => {
    expect(isNextControlFlowError(new TypeError("Failed to fetch"))).toBe(
      false,
    );
    expect(isNextControlFlowError({ digest: 123 })).toBe(false);
    expect(isNextControlFlowError(null)).toBe(false);
    expect(isNextControlFlowError("NEXT_REDIRECT")).toBe(false);
  });
});

describe("withActionFallback", () => {
  const fd = new FormData();

  it("passes through a resolved state", async () => {
    const wrapped = withActionFallback(
      async () => ({ ok: true }),
      () => ({ ok: false }),
    );
    await expect(wrapped({ ok: false }, fd)).resolves.toEqual({ ok: true });
  });

  it("turns a rejection into the fallback state", async () => {
    const err = new TypeError("Failed to fetch");
    const wrapped = withActionFallback<{ error?: string }>(
      async () => {
        throw err;
      },
      (e) => ({ error: e === err ? "network" : "other" }),
    );
    await expect(wrapped({}, fd)).resolves.toEqual({ error: "network" });
  });

  it("rethrows Next redirects", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/dashboard;307;",
    });
    const wrapped = withActionFallback(
      async () => {
        throw redirect;
      },
      () => ({}),
    );
    await expect(wrapped({}, fd)).rejects.toBe(redirect);
  });
});
