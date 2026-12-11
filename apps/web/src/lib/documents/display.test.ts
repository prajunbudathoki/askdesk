import { describe, expect, it } from "vitest";
import {
  type DocumentRecord,
  displayStatus,
  formatSize,
  PROCESSING_STOPPED,
  passagesLabel,
  STALE_PROCESSING_MS,
  STALE_UPLOAD_MS,
  toDisplayDocuments,
} from "./display";
import { UPLOAD_DIDNT_FINISH } from "./upload";

const now = new Date("2026-12-09T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const MIN = 60_000;

function doc(overrides: Partial<DocumentRecord>): DocumentRecord {
  return {
    id: "d1",
    name: "Pricing.md",
    contentType: "text/markdown",
    sizeBytes: 1000,
    status: "ready",
    error: null,
    passageCount: 4,
    createdAt: ago(MIN),
    processedAt: null,
    ...overrides,
  };
}

describe("displayStatus", () => {
  it("shows a recent upload as uploading", () => {
    expect(displayStatus(doc({ status: "uploading" }), now)).toEqual({
      kind: "uploading",
    });
    expect(
      displayStatus(
        doc({ status: "uploading", createdAt: ago(STALE_UPLOAD_MS) }),
        now,
      ).kind,
    ).toBe("uploading");
  });

  it("shows an upload stuck over 15 minutes as failed, without Retry", () => {
    expect(
      displayStatus(
        doc({ status: "uploading", createdAt: ago(STALE_UPLOAD_MS + 1) }),
        now,
      ),
    ).toEqual({ kind: "failed", reason: UPLOAD_DIDNT_FINISH, canRetry: false });
  });

  it("times out processing only after 15 minutes without progress", () => {
    const stopped = {
      kind: "failed",
      reason: PROCESSING_STOPPED,
      canRetry: true,
    };
    // Recent progress keeps an old Document processing.
    expect(
      displayStatus(
        doc({
          status: "processing",
          createdAt: ago(60 * MIN),
          processedAt: ago(STALE_PROCESSING_MS),
        }),
        now,
      ),
    ).toEqual({ kind: "processing" });
    expect(
      displayStatus(
        doc({
          status: "processing",
          createdAt: ago(60 * MIN),
          processedAt: ago(STALE_PROCESSING_MS + 1),
        }),
        now,
      ),
    ).toEqual(stopped);
    // Without a progress mark, the upload time counts.
    expect(
      displayStatus(
        doc({ status: "processing", createdAt: ago(STALE_PROCESSING_MS + 1) }),
        now,
      ),
    ).toEqual(stopped);
  });

  it("carries the Passage count and the failure reason", () => {
    expect(displayStatus(doc({ passageCount: 7 }), now)).toEqual({
      kind: "ready",
      passages: 7,
    });
    expect(
      displayStatus(
        doc({
          status: "failed",
          error: "No text found: is this a scanned PDF?",
        }),
        now,
      ),
    ).toEqual({
      kind: "failed",
      reason: "No text found: is this a scanned PDF?",
      canRetry: true,
    });
    expect(
      displayStatus(doc({ status: "failed", error: UPLOAD_DIDNT_FINISH }), now),
    ).toMatchObject({ canRetry: false });
  });
});

describe("toDisplayDocuments", () => {
  it("sorts newest first and marks an in-progress same-name upload as replacing", () => {
    const old = doc({ id: "old", createdAt: ago(60 * MIN) });
    const fresh = doc({ id: "new", status: "processing", createdAt: ago(MIN) });
    const other = doc({
      id: "other",
      name: "FAQ.pdf",
      status: "processing",
      createdAt: ago(2 * MIN),
    });
    const list = toDisplayDocuments([old, other, fresh], now);
    expect(list.map((d) => [d.id, d.replacing])).toEqual([
      ["new", true],
      ["other", false],
      ["old", false],
    ]);
  });

  it("doesn't mark a finished or stale upload as replacing", () => {
    const old = doc({ id: "old", createdAt: ago(120 * MIN) });
    const failed = doc({ id: "f", status: "failed", error: "Nope." });
    const stale = doc({
      id: "s",
      status: "uploading",
      createdAt: ago(STALE_UPLOAD_MS + MIN),
    });
    const list = toDisplayDocuments([old, failed, stale], now);
    expect(list.every((d) => !d.replacing)).toBe(true);
  });
});

it("formats sizes", () => {
  expect(formatSize(820)).toBe("820 B");
  expect(formatSize(1536)).toBe("1.5 KB");
  expect(formatSize(12 * 1024 + 300)).toBe("12 KB");
  expect(formatSize(1.4 * 1024 * 1024)).toBe("1.4 MB");
  expect(formatSize(10 * 1024 * 1024)).toBe("10 MB");
});

it("labels Passage counts", () => {
  expect(passagesLabel(1)).toBe("1 Passage");
  expect(passagesLabel(12)).toBe("12 Passages");
});
