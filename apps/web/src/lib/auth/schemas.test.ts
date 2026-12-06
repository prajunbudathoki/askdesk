import { describe, expect, it } from "vitest";
import {
  emailSchema,
  firstFieldErrors,
  formString,
  nameSchema,
  newPasswordSchema,
  otpSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "./schemas";

const messageOf = (r: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) => (r.success ? undefined : r.error?.issues[0]?.message);

describe("emailSchema", () => {
  it("trims and accepts a valid address", () => {
    expect(emailSchema.parse("  qa@askdesk.test ")).toBe("qa@askdesk.test");
  });
  it.each([
    ["", "Enter your email."],
    ["   ", "Enter your email."],
    ["nope", "Enter a valid email address."],
    [`${"a".repeat(250)}@x.io`, "Enter a valid email address."],
  ])("rejects %j", (value, message) => {
    expect(messageOf(emailSchema.safeParse(value))).toBe(message);
  });
});

describe("newPasswordSchema", () => {
  it("accepts 8 and 128 characters", () => {
    expect(newPasswordSchema.safeParse("a".repeat(8)).success).toBe(true);
    expect(newPasswordSchema.safeParse("a".repeat(128)).success).toBe(true);
  });
  it.each([
    ["", "Enter a password."],
    ["1234567", "Use at least 8 characters."],
    ["a".repeat(129), "Use 128 characters or fewer."],
  ])("rejects %j", (value, message) => {
    expect(messageOf(newPasswordSchema.safeParse(value))).toBe(message);
  });
  it("does not trim (spaces are allowed in passwords)", () => {
    expect(newPasswordSchema.parse("  pass word  ")).toBe("  pass word  ");
  });
});

describe("nameSchema", () => {
  it("trims", () => {
    expect(nameSchema.parse("  Ada  ")).toBe("Ada");
  });
  it("rejects blank and over 80", () => {
    expect(messageOf(nameSchema.safeParse("   "))).toBe("Enter your name.");
    expect(messageOf(nameSchema.safeParse("a".repeat(81)))).toBe(
      "Use 80 characters or fewer.",
    );
  });
});

describe("otpSchema", () => {
  it("accepts exactly 6 digits", () => {
    expect(otpSchema.parse("012345")).toBe("012345");
  });
  it.each(["", "12345", "1234567", "12a456", "12 456"])("rejects %j", (v) => {
    expect(messageOf(otpSchema.safeParse(v))).toBe("Enter the 6-digit code.");
  });
});

describe("signInSchema", () => {
  it("only requires a non-empty password", () => {
    expect(
      signInSchema.safeParse({ email: "a@b.co", password: "x" }).success,
    ).toBe(true);
  });
  it("reports one message per field", () => {
    const r = signInSchema.safeParse({ email: "", password: "" });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(firstFieldErrors(r.error)).toEqual({
        email: "Enter your email.",
        password: "Enter your password.",
      });
    }
  });
});

describe("signUpSchema", () => {
  it("validates every field", () => {
    const r = signUpSchema.safeParse({
      name: "",
      email: "x",
      password: "short",
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(firstFieldErrors(r.error)).toEqual({
        name: "Enter your name.",
        email: "Enter a valid email address.",
        password: "Use at least 8 characters.",
      });
    }
  });
});

describe("resetPasswordSchema", () => {
  it("accepts matching passwords", () => {
    expect(
      resetPasswordSchema.safeParse({
        password: "longenough",
        confirmPassword: "longenough",
      }).success,
    ).toBe(true);
  });
  it("flags a mismatch on the confirm field", () => {
    const r = resetPasswordSchema.safeParse({
      password: "longenough",
      confirmPassword: "different1",
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(firstFieldErrors(r.error)).toEqual({
        confirmPassword: "Passwords don't match.",
      });
    }
  });
});

describe("formString", () => {
  it("reads strings and ignores missing values and files", () => {
    const fd = new FormData();
    fd.set("a", "1");
    fd.set("f", new Blob(["x"]));
    expect(formString(fd, "a")).toBe("1");
    expect(formString(fd, "missing")).toBe("");
    expect(formString(fd, "f")).toBe("");
  });
});
