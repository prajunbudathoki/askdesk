import { describe, expect, it } from "vitest";
import { FAILURE_REASONS, failureFor, ProcessingFailure } from "./failure";

describe("failureFor", () => {
  it("keeps a ProcessingFailure's reason", () => {
    const f = failureFor(new ProcessingFailure("too_large"));
    expect(f.code).toBe("too_large");
    expect(f.message).toBe("The file is larger than 10 MB.");
  });

  it("maps unexpected errors to the try-later reason, keeping the cause", () => {
    const cause = new Error("boom");
    const f = failureFor(cause);
    expect(f.message).toBe("Couldn't process right now. Try again later.");
    expect(f.cause).toBe(cause);
  });

  it("has one-line, plain-language reasons", () => {
    for (const reason of Object.values(FAILURE_REASONS)) {
      expect(reason).not.toMatch(/\n/);
      expect(reason.length).toBeLessThan(80);
    }
    expect(FAILURE_REASONS.no_text_pdf).toBe(
      "No text found: is this a scanned PDF?",
    );
  });
});
