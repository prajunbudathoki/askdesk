import { describe, expect, it, vi } from "vitest";

vi.mock("@askdesk/knowledge", () => ({
  embedQuery: vi.fn(),
  toVectorLiteral: vi.fn(),
}));

const { fusePassages, RETRIEVAL } = await import("./retrieve");

const hit = (id: string) => ({
  id,
  documentName: `${id}.md`,
  heading: null,
  content: `content ${id}`,
});
const v = (id: string, similarity: number) => ({ ...hit(id), similarity });
const t = (id: string, rank = 0.1) => ({ ...hit(id), rank });

describe("fusePassages", () => {
  it("ranks Passages found by both searches first (RRF, k=60)", () => {
    const fused = fusePassages({
      vector: [v("a", 0.9), v("b", 0.8), v("c", 0.7)],
      text: [t("c"), t("d")],
    });
    expect(fused.map((p) => p.id)).toEqual(["c", "a", "b", "d"]);
    expect(fused[0]?.score).toBeCloseTo(1 / 63 + 1 / 61);
    expect(fused[1]?.score).toBeCloseTo(1 / 61);
  });

  it("drops weak vector-only hits but keeps them when full-text agrees", () => {
    const fused = fusePassages({
      vector: [v("strong", 0.6), v("weak", 0.2), v("weak-but-text", 0.1)],
      text: [t("weak-but-text")],
    });
    expect(fused.map((p) => p.id).sort()).toEqual(["strong", "weak-but-text"]);
    expect(RETRIEVAL.minSimilarity).toBe(0.45);
  });

  it("keeps the top 6", () => {
    const vector = Array.from({ length: 20 }, (_, i) => v(`v${i}`, 0.9));
    const text = Array.from({ length: 20 }, (_, i) => t(`t${i}`));
    expect(fusePassages({ vector, text })).toHaveLength(RETRIEVAL.keep);
  });

  it("returns nothing when nothing clears the bar", () => {
    expect(fusePassages({ vector: [v("x", 0.3)], text: [] })).toEqual([]);
  });
});
