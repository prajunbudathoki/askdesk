import { describe, expect, it } from "vitest";
import { domainInputSchema, isOriginAllowed, normalizeDomain } from "./domains";

describe("normalizeDomain", () => {
  it.each([
    ["example.com", "example.com"],
    ["  WWW.Example.COM ", "www.example.com"],
    ["https://shop.example.co.uk/pricing?x=1", "shop.example.co.uk"],
    ["http://example.com:8080", "example.com"],
    ["*.example.com", "example.com"],
    ["example.com.", "example.com"],
  ])("%j → %s", (input, out) => {
    expect(normalizeDomain(input)).toBe(out);
  });
  it.each([
    "",
    "localhost",
    "192.168.0.1",
    "not a domain",
    "example",
    "-bad.com",
    "a..b.com",
  ])("rejects %j", (input) => {
    expect(normalizeDomain(input)).toBeNull();
  });
});

describe("domainInputSchema", () => {
  it("explains localhost", () => {
    const r = domainInputSchema.safeParse("localhost:3000");
    expect(r.success).toBe(false);
    if (!r.success)
      expect(r.error.issues[0]?.message).toBe("localhost is always allowed.");
  });
  it("rejects junk with an example", () => {
    const r = domainInputSchema.safeParse("nope");
    expect(r.success).toBe(false);
    if (!r.success)
      expect(r.error.issues[0]?.message).toBe(
        "Enter a valid domain, like example.com.",
      );
  });
  it("normalizes", () => {
    expect(domainInputSchema.parse("https://Example.com/")).toBe("example.com");
  });
});

describe("isOriginAllowed", () => {
  const domains = ["example.com"];
  it("allows localhost always", () => {
    expect(isOriginAllowed("http://localhost:3000", [])).toBe(true);
    expect(isOriginAllowed("http://127.0.0.1:5173", [])).toBe(true);
  });
  it("allows the domain and its subdomains", () => {
    expect(isOriginAllowed("https://example.com", domains)).toBe(true);
    expect(isOriginAllowed("https://shop.example.com", domains)).toBe(true);
  });
  it("lets a www. domain cover its bare parent, exactly", () => {
    expect(isOriginAllowed("https://example.com", ["www.example.com"])).toBe(
      true,
    );
    expect(
      isOriginAllowed("https://shop.example.com", ["www.example.com"]),
    ).toBe(false);
    expect(isOriginAllowed("https://evil.co.uk", ["www.co.uk"])).toBe(false);
  });
  it("rejects look-alikes and garbage", () => {
    expect(isOriginAllowed("https://evilexample.com", domains)).toBe(false);
    expect(isOriginAllowed("https://example.com.evil.io", domains)).toBe(false);
    expect(isOriginAllowed("null", domains)).toBe(false);
  });
});
