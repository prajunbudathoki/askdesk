import { describe, expect, it } from "vitest";
import { getInitials } from "./initials";

describe("getInitials", () => {
  it.each([
    ["Ada Lovelace", "ada@x.test", "AL"],
    ["  grace   brewster  hopper ", "g@x.test", "GH"],
    ["Cher", "cher@x.test", "C"],
    ["élodie durand", null, "ÉD"],
    ["", "qa-dash@askdesk.test", "Q"],
    [null, " zed@x.test", "Z"],
    [undefined, undefined, "?"],
    ["   ", "", "?"],
  ])("%j / %j → %s", (name, email, expected) => {
    expect(getInitials(name, email)).toBe(expected);
  });
});
