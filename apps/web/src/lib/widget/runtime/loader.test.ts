import { describe, expect, it } from "vitest";
import { frameStyle, loaderScript } from "./loader";

describe("frameStyle", () => {
  it("is launcher-sized when closed, at any width", () => {
    expect(frameStyle(false, 1440)).toMatchObject({
      width: "96px",
      height: "96px",
    });
    expect(frameStyle(false, 375)).toMatchObject({ width: "96px" });
  });

  it("is a panel on desktop and the full screen on phones", () => {
    expect(frameStyle(true, 1440)).toMatchObject({
      width: "420px",
      height: "min(704px, 100%)",
    });
    expect(frameStyle(true, 480)).toEqual({
      width: "100%",
      height: "100%",
      top: "0",
      left: "0",
    });
  });
});

describe("loaderScript", () => {
  it("is valid JavaScript", () => {
    expect(() => new Function(loaderScript())).not.toThrow();
  });

  it("only talks to the app origin", () => {
    const src = loaderScript();
    expect(src).toContain("event.origin !== appOrigin");
    expect(src).toContain("postMessage(message, appOrigin)");
    expect(src).not.toContain('"*"');
  });
});
