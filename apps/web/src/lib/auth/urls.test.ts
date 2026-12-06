import { describe, expect, it } from "vitest";
import { absoluteUrl, authHref } from "./urls";

describe("authHref", () => {
  it("returns the bare path without params", () => {
    expect(authHref("/auth/sign-in")).toBe("/auth/sign-in");
  });
  it("drops empty values and the default redirectTo", () => {
    expect(
      authHref("/auth/sign-in", {
        redirectTo: "/dashboard",
        error: "",
        notice: null,
      }),
    ).toBe("/auth/sign-in");
  });
  it("encodes params", () => {
    expect(
      authHref("/auth/verify-email", {
        email: "a+b@x.co",
        redirectTo: "/dashboard/inbox?c=1",
      }),
    ).toBe(
      "/auth/verify-email?email=a%2Bb%40x.co&redirectTo=%2Fdashboard%2Finbox%3Fc%3D1",
    );
  });
});

describe("absoluteUrl", () => {
  it("joins a path onto the origin", () => {
    expect(absoluteUrl("http://localhost:3000", "/dashboard?x=1")).toBe(
      "http://localhost:3000/dashboard?x=1",
    );
  });
});
