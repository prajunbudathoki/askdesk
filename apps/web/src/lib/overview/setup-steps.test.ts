import { describe, expect, it } from "vitest";
import { currentStep, setupSteps } from "./setup-steps";

const none = { documentReady: false, domainAdded: false, widgetSeen: false };

describe("setupSteps", () => {
  it("links each step to where it's done", () => {
    expect(setupSteps(none).map((s) => s.href)).toEqual([
      "/dashboard/documents",
      "/dashboard/settings#domains",
      "/dashboard/settings#install",
    ]);
  });
  it("marks the first unfinished step current, in any order of completion", () => {
    expect(currentStep(setupSteps(none))).toBe(0);
    expect(currentStep(setupSteps({ ...none, documentReady: true }))).toBe(1);
    expect(currentStep(setupSteps({ ...none, domainAdded: true }))).toBe(0);
    expect(
      currentStep(
        setupSteps({
          documentReady: true,
          domainAdded: true,
          widgetSeen: true,
        }),
      ),
    ).toBe(-1);
  });
});
