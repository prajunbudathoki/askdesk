import { describe, expect, it } from "vitest";
import { documentKey, isUuid, parseDocumentKey } from "./key";

const id = "0b6f3c1e-8d2a-4f7b-9c1d-2e3f4a5b6c7d";

describe("parseDocumentKey", () => {
  it("reads both ids from a Document key", () => {
    expect(parseDocumentKey(`workspaces/org_123/documents/${id}`)).toEqual({
      workspaceId: "org_123",
      documentId: id,
    });
  });

  it("round-trips with documentKey", () => {
    const ref = { workspaceId: "ws-1", documentId: id };
    expect(parseDocumentKey(documentKey(ref))).toEqual(ref);
  });

  it("lowercases the document id", () => {
    expect(
      parseDocumentKey(`workspaces/w/documents/${id.toUpperCase()}`)
        ?.documentId,
    ).toBe(id);
  });

  it.each([
    "smoke.txt",
    `workspaces/w/documents/${id}/extra`,
    `workspaces//documents/${id}`,
    "workspaces/w/documents/not-a-uuid",
    `workspaces/w/avatars/${id}`,
    `prefix/workspaces/w/documents/${id}`,
  ])("ignores %s", (key) => {
    expect(parseDocumentKey(key)).toBeNull();
  });
});

describe("isUuid", () => {
  it("accepts uuids only", () => {
    expect(isUuid(id)).toBe(true);
    expect(isUuid("nope")).toBe(false);
    expect(isUuid(42)).toBe(false);
  });
});
