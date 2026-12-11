import { describe, expect, it } from "vitest";
import { ProcessingFailure } from "./failure";
import { decodeText, detectKind, kindFromName, sniff } from "./sniff";

const bytes = (s: string) => new TextEncoder().encode(s);
const pdf = bytes("%PDF-1.7\n...");
const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);

describe("kindFromName", () => {
  it.each([
    ["Guide.PDF", "pdf"],
    ["a.docx", "docx"],
    ["readme.md", "md"],
    ["notes.markdown", "md"],
    ["faq.txt", "txt"],
    ["old.doc", null],
    ["noext", null],
  ])("%s → %s", (name, kind) => {
    expect(kindFromName(name)).toBe(kind);
  });
});

describe("sniff", () => {
  it("recognises PDF and ZIP magic bytes", () => {
    expect(sniff(pdf)).toBe("pdf");
    expect(sniff(zip)).toBe("zip");
  });

  it("accepts UTF-8 text, rejects NULs and invalid UTF-8", () => {
    expect(sniff(bytes("# Hello — café"))).toBe("text");
    expect(sniff(new Uint8Array([0x68, 0x00, 0x69]))).toBeNull();
    expect(sniff(new Uint8Array([0xff, 0xfe, 0x41]))).toBeNull();
  });
});

describe("decodeText", () => {
  it("strips a UTF-8 BOM", () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x68, 0x69]))).toBe(
      "hi",
    );
  });
});

describe("detectKind", () => {
  it("returns the kind when bytes match the name", () => {
    expect(detectKind("a.pdf", pdf)).toBe("pdf");
    expect(detectKind("a.docx", zip)).toBe("docx");
    expect(detectKind("a.md", bytes("# x"))).toBe("md");
    expect(detectKind("a.txt", bytes("x"))).toBe("txt");
  });

  it.each([
    ["a.pdf", bytes("just text")],
    ["a.docx", pdf],
    ["a.txt", pdf],
    ["a.md", zip],
    ["a.exe", bytes("x")],
  ])("rejects %s with mismatched bytes", (name, data) => {
    const run = () => detectKind(name, data);
    expect(run).toThrow(ProcessingFailure);
    expect(run).toThrow(
      "This file isn't a PDF, Word document, Markdown or text file.",
    );
  });
});
