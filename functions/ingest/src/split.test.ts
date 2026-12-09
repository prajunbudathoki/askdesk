import { describe, expect, it } from "vitest";
import { MAX_PASSAGES } from "./config";
import {
  htmlToText,
  normalizeWhitespace,
  pdfPagesToPassages,
  sectionsToPassages,
  slidingWindows,
  splitHtml,
  splitMarkdown,
} from "./split";

const sizes = { target: 100, max: 130, overlap: 20 };
const words = (n: number, w = "word") =>
  Array.from({ length: n }, (_, i) => `${w}${i}`).join(" ");

describe("normalizeWhitespace", () => {
  it("unifies newlines, spaces and blank runs", () => {
    expect(normalizeWhitespace(" a\t\u00a0 b \r\n\r\n\r\n\n c  ")).toBe(
      "a b\n\nc",
    );
  });
});

describe("slidingWindows", () => {
  it("keeps short text whole", () => {
    expect(slidingWindows("short text", sizes)).toEqual([
      { start: 0, text: "short text" },
    ]);
  });

  it("returns nothing for blank text", () => {
    expect(slidingWindows("  \n ", sizes)).toEqual([]);
  });

  it("cuts long text into overlapping windows on word breaks", () => {
    const text = words(200);
    const windows = slidingWindows(text, sizes);
    expect(windows.length).toBeGreaterThan(5);
    for (const w of windows) {
      expect(w.text.length).toBeLessThanOrEqual(sizes.max);
      // Every window starts and ends on a whole word.
      expect(w.text).toMatch(/^word\d+( word\d+)*$/);
    }
    // Consecutive windows share text.
    for (let i = 1; i < windows.length; i++) {
      const prev = windows[i - 1]?.text.split(" ") ?? [];
      const first = windows[i]?.text.split(" ")[0];
      expect(prev).toContain(first);
    }
    // Nothing is lost: the last word is in the last window.
    expect(windows.at(-1)?.text.endsWith("word199")).toBe(true);
  });

  it("prefers paragraph breaks", () => {
    const text = `${words(20, "a")}\n\n${words(30, "b")}`;
    const [first] = slidingWindows(text, sizes);
    expect(first?.text).toBe(words(20, "a"));
  });

  it("always makes progress on text without breaks", () => {
    const windows = slidingWindows("x".repeat(1000), sizes);
    expect(windows.length).toBeGreaterThan(5);
    expect(windows.length).toBeLessThan(20);
  });
});

describe("splitMarkdown", () => {
  it("splits on #, ## and ### and keeps the nearest heading", () => {
    const md = [
      "Intro line",
      "# Title",
      "Welcome.",
      "## Billing ##",
      "Pay monthly.",
      "#### Deep",
      "Still billing.",
      "### Refunds",
      "Within 30 days.",
    ].join("\n");
    expect(splitMarkdown(md).map((s) => [s.heading, s.text.trim()])).toEqual([
      [null, "Intro line"],
      ["Title", "Welcome."],
      ["Billing", "Pay monthly.\n#### Deep\nStill billing."],
      ["Refunds", "Within 30 days."],
    ]);
  });

  it("ignores headings inside fenced code", () => {
    const md = "# A\n```sh\n# not a heading\n```\ntext";
    const sections = splitMarkdown(md);
    expect(sections.map((s) => s.heading)).toEqual([null, "A"]);
    expect(sections[1]?.text).toContain("# not a heading");
  });

  it("needs a space after the hashes", () => {
    expect(splitMarkdown("#hashtag\ntext")).toEqual([
      { heading: null, text: "#hashtag\ntext" },
    ]);
  });
});

describe("htmlToText / splitHtml", () => {
  it("turns mammoth HTML into text", () => {
    expect(
      normalizeWhitespace(
        htmlToText(
          "<p>A &amp; B&#39;s</p><ul><li>one</li><li>two</li></ul><table><tr><td>x</td><td>y</td></tr></table>",
        ),
      ),
    ).toBe("A & B's\n\n- one\n- two\n\nx y");
  });

  it("splits on h1–h3 only", () => {
    const html =
      "<p>Lead</p><h1>Setup</h1><p>Install.</p><h4>Note</h4><p>More.</p><h2><strong>FAQ</strong></h2><p>Q?</p>";
    expect(
      splitHtml(html).map((s) => [s.heading, normalizeWhitespace(s.text)]),
    ).toEqual([
      [null, "Lead"],
      ["Setup", "Install.\n\nNote\n\nMore."],
      ["FAQ", "Q?"],
    ]);
  });
});

describe("sectionsToPassages", () => {
  it("numbers Passages, drops empty sections, and splits long ones", () => {
    const passages = sectionsToPassages(
      [
        { heading: "Empty", text: "  \n " },
        { heading: "Short", text: "Hello   world" },
        { heading: "Long", text: words(100) },
      ],
      sizes,
    );
    expect(passages[0]).toEqual({
      position: 0,
      heading: "Short",
      content: "Hello world",
    });
    expect(passages.length).toBeGreaterThan(3);
    expect(passages.slice(1).every((p) => p.heading === "Long")).toBe(true);
    expect(passages.map((p) => p.position)).toEqual(passages.map((_, i) => i));
  });

  it("fails beyond the Passage cap", () => {
    const tiny = { target: 4, max: 4, overlap: 0 };
    const text = Array.from({ length: MAX_PASSAGES + 1 }, () => "abc").join(
      "\n\n",
    );
    expect(() => sectionsToPassages([{ heading: null, text }], tiny)).toThrow(
      "This file is too long to process.",
    );
  });
});

describe("pdfPagesToPassages", () => {
  it("labels each Passage with the page it starts on", () => {
    const passages = pdfPagesToPassages(
      [words(15, "a"), "   ", words(40, "c")],
      sizes,
    );
    expect(passages[0]?.heading).toBe("Page 1");
    expect(passages.at(-1)?.heading).toBe("Page 3");
    expect(passages.some((p) => p.heading === "Page 2")).toBe(false);
  });

  it("returns nothing for pages without text", () => {
    expect(pdfPagesToPassages(["", " \n "], sizes)).toEqual([]);
  });
});
