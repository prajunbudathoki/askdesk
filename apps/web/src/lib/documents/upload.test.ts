import { describe, expect, it } from "vitest";
import {
  CONTENT_TYPES,
  checkUpload,
  DOCUMENT_MAX_BYTES,
  documentObjectKey,
  extensionOf,
  sanitizeName,
} from "./upload";

const file = (name: string, type = "", size = 1000) => ({ name, type, size });

describe("checkUpload", () => {
  it.each([
    ["guide.pdf", "application/pdf", CONTENT_TYPES.pdf],
    ["Guide.PDF", "", CONTENT_TYPES.pdf],
    ["terms.docx", CONTENT_TYPES.docx, CONTENT_TYPES.docx],
    ["readme.md", "", "text/markdown"],
    ["readme.md", "text/x-markdown", "text/markdown"],
    ["readme.md", "text/plain", "text/markdown"],
    ["readme.md", "application/octet-stream", "text/markdown"],
    ["notes.txt", "text/plain; charset=utf-8", "text/plain"],
  ])("accepts %s sent as %j", (name, type, contentType) => {
    expect(checkUpload(file(name, type))).toEqual({
      ok: true,
      name,
      size: 1000,
      contentType,
    });
  });

  it.each([
    ["photo.png", "image/png"],
    ["slides.pptx", ""],
    ["old.doc", "application/msword"],
    ["noextension", "text/plain"],
    [".md", "text/markdown"],
    // Right extension, wrong kind of file.
    ["fake.pdf", "image/png"],
    ["fake.txt", "application/pdf"],
  ])("rejects %s sent as %j", (name, type) => {
    const result = checkUpload(file(name, type));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/isn't supported/);
  });

  it("enforces size bounds", () => {
    expect(checkUpload(file("a.txt", "text/plain", 0))).toEqual({
      ok: false,
      error: "a.txt is empty.",
    });
    expect(
      checkUpload(file("a.txt", "text/plain", DOCUMENT_MAX_BYTES)).ok,
    ).toBe(true);
    expect(
      checkUpload(file("a.txt", "text/plain", DOCUMENT_MAX_BYTES + 1)),
    ).toEqual({ ok: false, error: "a.txt is over 10 MB." });
  });

  it("sanitizes and bounds the name", () => {
    const result = checkUpload(file("C:\\Users\\me\\  Pricing.md  "));
    expect(result.ok && result.name).toBe("Pricing.md");
    expect(checkUpload(file("   ")).ok).toBe(false);
    expect(checkUpload(file(`${"a".repeat(252)}.md`)).ok).toBe(true);
    expect(checkUpload(file(`${"a".repeat(253)}.md`)).ok).toBe(false);
  });
});

describe("sanitizeName", () => {
  it("keeps only the last path segment, without control characters", () => {
    expect(sanitizeName("../../etc/passwd.txt")).toBe("passwd.txt");
    expect(sanitizeName("a/b\\c.pdf")).toBe("c.pdf");
    expect(sanitizeName("bad\u0000name\n.md")).toBe("badname.md");
    expect(sanitizeName("  Spaced name.txt ")).toBe("Spaced name.txt");
  });
});

it("reads the extension case-insensitively", () => {
  expect(extensionOf("A.Tar.GZ")).toBe("gz");
  expect(extensionOf(".env")).toBe("");
  expect(extensionOf("none")).toBe("");
});

it("builds the object key agreed with the ingest function", () => {
  expect(documentObjectKey("ws_1", "doc-1")).toBe(
    "workspaces/ws_1/documents/doc-1",
  );
});
