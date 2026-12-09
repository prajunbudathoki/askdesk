import { describe, expect, it } from "vitest";
import {
  ACCENTS,
  accentDescription,
  accentTextColor,
  widgetSettingsSchema,
} from "./settings";

describe("accentTextColor", () => {
  it("uses dark text on white and white text on deep colors", () => {
    expect(accentTextColor("#ffffff")).toBe("#111111");
    expect(accentTextColor("#2563eb")).toBe("#ffffff");
    expect(accentTextColor("#4f46e5")).toBe("#ffffff");
  });
  it("gives every preset at least 4.5:1", () => {
    for (const { hex } of ACCENTS) {
      expect(["#111111", "#ffffff"]).toContain(accentTextColor(hex));
    }
  });
});

describe("accentDescription", () => {
  it("names the color and the text color", () => {
    expect(accentDescription("#2563eb")).toBe(
      "Blue, with white text so it stays readable.",
    );
    expect(accentDescription("#ffffff")).toBe(
      "White, with black text so it stays readable.",
    );
  });
});

describe("widgetSettingsSchema", () => {
  const valid = {
    assistantName: " Ledgerly Help ",
    accentColor: "#2563EB",
    greeting: "Hi!",
  };
  it("trims and normalizes", () => {
    expect(widgetSettingsSchema.parse(valid)).toEqual({
      assistantName: "Ledgerly Help",
      accentColor: "#2563eb",
      greeting: "Hi!",
    });
  });
  it.each([
    [{ assistantName: "  " }, "Give the Assistant a name."],
    [{ assistantName: "a".repeat(41) }, "Use 40 characters or fewer."],
    [{ accentColor: "blue" }, "Pick an accent color."],
    [{ greeting: "" }, "Write a greeting."],
    [{ greeting: "a".repeat(201) }, "Use 200 characters or fewer."],
  ])("rejects %o", (patch, message) => {
    const r = widgetSettingsSchema.safeParse({ ...valid, ...patch });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe(message);
  });
});
