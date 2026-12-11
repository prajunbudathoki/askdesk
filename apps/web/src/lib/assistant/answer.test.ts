import { describe, expect, it } from "vitest";
import { excerpt, toPromptPassages, toSources, validateAnswer } from "./answer";
import type { RetrievedPassage } from "./retrieve";

const passages: RetrievedPassage[] = [
  {
    id: "uuid-1",
    documentName: "Pricing.md",
    heading: "Plans",
    content: "Pro is $20.",
    score: 1,
  },
  {
    id: "uuid-2",
    documentName: "FAQ.md",
    heading: null,
    content: "We refund within 30 days.",
    score: 0.5,
  },
];

describe("validateAnswer", () => {
  it("accepts an answer citing retrieved Passages, mapping labels to ids", () => {
    const result = validateAnswer(
      { answerable: true, answer: " Pro is $20 a month. ", passageIds: ["p1"] },
      passages,
    );
    expect(result).toEqual({
      ok: true,
      answer: "Pro is $20 a month.",
      used: [passages[0]],
    });
  });

  it.each([
    ["not answerable", { answerable: false, answer: "x", passageIds: ["p1"] }],
    ["empty answer", { answerable: true, answer: "  ", passageIds: ["p1"] }],
    ["no citations", { answerable: true, answer: "x", passageIds: [] }],
    [
      "unknown Passage",
      { answerable: true, answer: "x", passageIds: ["p1", "p9"] },
    ],
    ["raw uuid", { answerable: true, answer: "x", passageIds: ["uuid-1"] }],
  ])("rejects %s", (_, output) => {
    expect(validateAnswer(output, passages)).toEqual({ ok: false });
  });
});

describe("sources", () => {
  it("labels Passages p1… for the prompt", () => {
    expect(toPromptPassages(passages).map((p) => p.id)).toEqual(["p1", "p2"]);
  });

  it("snapshots document name and a ≤300 char excerpt", () => {
    const long = {
      ...passages[0],
      content: `${"word ".repeat(100)}\n\nend`,
    } as RetrievedPassage;
    const [source] = toSources([long]);
    expect(source?.documentName).toBe("Pricing.md");
    expect(source?.excerpt.length).toBeLessThanOrEqual(300);
    expect(source?.excerpt.endsWith("…")).toBe(true);
    expect(excerpt("short\n text")).toBe("short text");
  });
});
