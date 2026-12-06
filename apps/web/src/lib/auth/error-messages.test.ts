import { describe, expect, it } from "vitest";
import {
  AUTH_ERROR_MESSAGES,
  authErrorMessage,
  CALLBACK_ERROR_MESSAGES,
  callbackErrorMessage,
  classifyAuthError,
  noticeMessage,
} from "./error-messages";

/** Shape returned by server methods: `{ error: { code, status, message, statusText } }`. */
const server = (code: string, status: number, message = "x") => ({
  code,
  status,
  statusText: "",
  message,
});

/** Shape thrown by browser methods: normalized fields plus the raw body on `.error`. */
const thrown = (
  code: string,
  status: number,
  raw: { code?: string; status: number; message?: string },
) => Object.assign(new Error(raw.message ?? "x"), { code, status, error: raw });

describe("classifyAuthError: server results", () => {
  it.each([
    [server("invalid_credentials", 401), "invalid_credentials"],
    [server("email_not_confirmed", 422), "email_not_confirmed"],
    [server("user_already_exists", 409), "user_exists"],
    [server("email_exists", 409), "user_exists"],
    [server("weak_password", 400), "weak_password"],
    [server("over_request_rate_limit", 429), "rate_limited"],
    [server("over_email_send_rate_limit", 429), "rate_limited"],
    [server("unexpected_failure", 429), "rate_limited"],
    [server("NETWORK_TIMEOUT", 502), "network"],
    [server("NETWORK_DNS", 502), "network"],
    [server("INTERNAL_ERROR", 502), "network"],
    [server("unexpected_failure", 500), "unknown"],
    [server("validation_failed", 400), "unknown"],
  ] as const)("%o → %s", (err, kind) => {
    expect(classifyAuthError(err)).toBe(kind);
  });

  it("recognises an unmapped duplicate sign-up by its message", () => {
    const err = server(
      "validation_failed",
      422,
      "User already exists. Use another email.",
    );
    expect(classifyAuthError(err)).toBe("user_exists");
  });
});

describe("classifyAuthError: thrown browser errors", () => {
  it.each([
    [
      thrown("validation_failed", 400, { code: "INVALID_OTP", status: 400 }),
      "invalid_otp",
    ],
    [
      thrown("validation_failed", 400, { code: "OTP_EXPIRED", status: 400 }),
      "otp_expired",
    ],
    [
      thrown("feature_not_supported", 403, {
        code: "TOO_MANY_ATTEMPTS",
        status: 403,
      }),
      "too_many_attempts",
    ],
    [
      thrown("bad_jwt", 401, { code: "INVALID_TOKEN", status: 400 }),
      "invalid_token",
    ],
    [
      thrown("invalid_credentials", 401, {
        code: "INVALID_EMAIL_OR_PASSWORD",
        status: 401,
      }),
      "invalid_credentials",
    ],
    [thrown("over_request_rate_limit", 429, { status: 429 }), "rate_limited"],
    [thrown("unexpected_failure", 500, { status: 429 }), "rate_limited"],
    [thrown("unexpected_failure", 502, { status: 502 }), "network"],
    [
      thrown("unexpected_failure", 500, { code: "NETWORK_ERROR", status: 500 }),
      "network",
    ],
    [
      thrown("validation_failed", 422, {
        code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
        status: 422,
      }),
      "user_exists",
    ],
    [
      thrown("weak_password", 400, { code: "PASSWORD_TOO_SHORT", status: 400 }),
      "weak_password",
    ],
    [thrown("unexpected_failure", 500, { status: 500 }), "unknown"],
  ] as const)("%o → %s", (err, kind) => {
    expect(classifyAuthError(err)).toBe(kind);
  });

  it("treats a rejected fetch (TypeError) as a network error", () => {
    expect(classifyAuthError(new TypeError("Failed to fetch"))).toBe("network");
  });

  it.each([null, undefined, "boom", 42, {}, new Error("x")])(
    "falls back to unknown for %o",
    (err) => {
      expect(classifyAuthError(err)).toBe("unknown");
    },
  );
});

describe("authErrorMessage", () => {
  it("uses the exact product copy", () => {
    expect(authErrorMessage(server("invalid_credentials", 401))).toBe(
      "Wrong email or password.",
    );
    expect(authErrorMessage(server("user_already_exists", 409))).toBe(
      "An account with this email already exists.",
    );
    expect(authErrorMessage(server("over_request_rate_limit", 429))).toBe(
      "Too many attempts, try again shortly.",
    );
    expect(authErrorMessage(server("NETWORK_ERROR", 502))).toBe(
      "Couldn't reach the server. Check your connection and try again.",
    );
    expect(authErrorMessage(undefined)).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("never echoes the upstream message", () => {
    const err = server("unexpected_failure", 500, "db password=hunter2");
    expect(authErrorMessage(err)).toBe(AUTH_ERROR_MESSAGES.unknown);
  });
});

describe("callbackErrorMessage", () => {
  it("returns null without an error", () => {
    expect(callbackErrorMessage(undefined)).toBeNull();
    expect(callbackErrorMessage("")).toBeNull();
  });
  it("explains an expired or used magic link", () => {
    expect(callbackErrorMessage("INVALID_TOKEN")).toEqual({
      kind: "expired_link",
      message: CALLBACK_ERROR_MESSAGES.expiredLink,
    });
    expect(callbackErrorMessage(["EXPIRED_TOKEN"])?.kind).toBe("expired_link");
  });
  it.each(["account_not_linked", "new_user_signup_disabled", "<script>"])(
    "shows generic copy for %s",
    (code) => {
      expect(callbackErrorMessage(code)).toEqual({
        kind: "generic",
        message: CALLBACK_ERROR_MESSAGES.generic,
      });
    },
  );
});

describe("noticeMessage", () => {
  it("only shows allowlisted notices", () => {
    expect(noticeMessage("password-updated")).toBe(
      "Password updated. Sign in with your new password.",
    );
    expect(noticeMessage("you-won")).toBeNull();
    expect(noticeMessage("toString")).toBeNull();
    expect(noticeMessage(undefined)).toBeNull();
  });
});
