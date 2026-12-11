import {
  HEADING_MAX_CHARS,
  MAX_PASSAGES,
  PASSAGE_MAX_CHARS,
  PASSAGE_OVERLAP_CHARS,
  PASSAGE_TARGET_CHARS,
} from "./config";
import { ProcessingFailure } from "./failure";

/** A run of text under one heading, before it is cut into Passages. */
export interface Section {
  heading: string | null;
  text: string;
}

export interface PassageDraft {
  position: number;
  heading: string | null;
  content: string;
}

export interface SizeOptions {
  target: number;
  max: number;
  overlap: number;
}

const DEFAULT_SIZES: SizeOptions = {
  target: PASSAGE_TARGET_CHARS,
  max: PASSAGE_MAX_CHARS,
  overlap: PASSAGE_OVERLAP_CHARS,
};

/** Unifies line endings and odd spaces, trims lines, and collapses blank runs. */
export function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(
      /[\t\f\v\u00a0\u1680\u2000-\u200b\u2028\u2029\u202f\u205f\u3000\ufeff]/g,
      " ",
    )
    .replace(/ {2,}/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface Window {
  start: number;
  text: string;
}

function lastIndexIn(text: string, needle: string, lo: number, hi: number) {
  const i = text.lastIndexOf(needle, hi - needle.length);
  return i >= lo ? i + needle.length : -1;
}

/** Where to end a window that starts at `start`: the latest natural break before `start + target`. */
function breakPoint(text: string, start: number, target: number): number {
  const hi = Math.min(text.length, start + target);
  const lo = start + Math.floor(target / 2);
  for (const needle of ["\n\n", "\n", ". ", "? ", "! ", "; ", " "]) {
    const at = lastIndexIn(text, needle, lo, hi);
    if (at > start) return at;
  }
  return hi;
}

/**
 * Cuts text into overlapping windows of about `target` characters, ending on
 * paragraph, sentence or word breaks. Text no longer than `max` is one window.
 */
export function slidingWindows(
  text: string,
  sizes: SizeOptions = DEFAULT_SIZES,
): Window[] {
  const out: Window[] = [];
  if (!text.trim()) return out;
  let start = 0;
  while (start < text.length) {
    if (text.length - start <= sizes.max) {
      out.push({ start, text: text.slice(start) });
      break;
    }
    const end = breakPoint(text, start, sizes.target);
    out.push({ start, text: text.slice(start, end) });
    // Step back by the overlap, then forward to a word start so no window opens mid-word.
    let next = Math.max(end - sizes.overlap, start + 1);
    const space = text.slice(next, end).search(/\s/);
    if (space >= 0) next += space + 1;
    start = Math.min(next, end);
  }
  return out
    .map((w) => ({ start: w.start, text: w.text.trim() }))
    .filter((w) => w.text.length > 0);
}

/** Splits Markdown on ATX headings (#, ##, ###), ignoring fenced code blocks. */
export function splitMarkdown(markdown: string): Section[] {
  const sections: Section[] = [];
  let heading: string | null = null;
  let lines: string[] = [];
  let fence: string | null = null;
  const flush = () => {
    sections.push({ heading, text: lines.join("\n") });
    lines = [];
  };
  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch?.[1]) {
      const marker = fenceMatch[1];
      if (fence === null) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length)
        fence = null;
      lines.push(line);
      continue;
    }
    const h =
      fence === null
        ? /^ {0,3}#{1,3}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line)
        : null;
    if (h?.[1]) {
      flush();
      heading = normalizeWhitespace(h[1]) || null;
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, body: string) => {
      if (body[0] === "#") {
        const code =
          body[1] === "x" || body[1] === "X"
            ? Number.parseInt(body.slice(2), 16)
            : Number.parseInt(body.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole;
      }
      return ENTITIES[body.toLowerCase()] ?? whole;
    },
  );
}

/** Plain text from the simple HTML mammoth produces (paragraphs, lists, tables). */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<\/(p|h[1-6]|ul|ol|table|blockquote|pre)>/gi, "\n\n")
      .replace(/<\/tr>/gi, "\n")
      .replace(/<\/t[dh]>/gi, " ")
      .replace(/<[^>]+>/g, ""),
  );
}

/** Splits mammoth's HTML on h1–h3 headings. */
export function splitHtml(html: string): Section[] {
  const sections: Section[] = [];
  const pattern = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let heading: string | null = null;
  let last = 0;
  for (const match of html.matchAll(pattern)) {
    sections.push({ heading, text: htmlToText(html.slice(last, match.index)) });
    heading = normalizeWhitespace(htmlToText(match[2] ?? "")) || null;
    last = match.index + match[0].length;
  }
  sections.push({ heading, text: htmlToText(html.slice(last)) });
  return sections;
}

/**
 * Joins PDF pages and cuts them into windows; each Passage's heading is the
 * page it starts on.
 */
export function pdfPagesToPassages(
  pages: string[],
  sizes: SizeOptions = DEFAULT_SIZES,
): PassageDraft[] {
  const starts: number[] = [];
  let text = "";
  for (const page of pages) {
    const clean = normalizeWhitespace(page);
    if (!clean) {
      starts.push(-1);
      continue;
    }
    if (text) text += "\n\n";
    starts.push(text.length);
    text += clean;
  }
  const pageAt = (offset: number) => {
    let page = 1;
    starts.forEach((s, i) => {
      if (s >= 0 && s <= offset) page = i + 1;
    });
    return page;
  };
  return capped(
    slidingWindows(text, sizes).map((w, position) => ({
      position,
      heading: `Page ${pageAt(w.start)}`,
      content: w.text,
    })),
  );
}

/** Cuts sections into Passages, splitting long sections and dropping empty ones. */
export function sectionsToPassages(
  sections: Section[],
  sizes: SizeOptions = DEFAULT_SIZES,
): PassageDraft[] {
  const out: PassageDraft[] = [];
  for (const section of sections) {
    for (const w of slidingWindows(normalizeWhitespace(section.text), sizes)) {
      out.push({
        position: out.length,
        heading: capHeading(section.heading),
        content: w.text,
      });
      if (out.length > MAX_PASSAGES) throw new ProcessingFailure("too_long");
    }
  }
  return capped(out);
}

function capHeading(heading: string | null): string | null {
  return heading === null ? null : heading.slice(0, HEADING_MAX_CHARS);
}

function capped(passages: PassageDraft[]): PassageDraft[] {
  if (passages.length > MAX_PASSAGES) throw new ProcessingFailure("too_long");
  return passages;
}
