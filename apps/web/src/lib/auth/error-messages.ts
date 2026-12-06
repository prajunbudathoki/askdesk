/**
 * Maps Neon Auth errors to the plain-language copy shown on auth screens.
 *
 * Handles both shapes the SDK produces:
 * - server methods (`auth.signIn.email` …) return `{ error: { code, status, message } }`
 *   where `code` is NORMALIZED (Supabase-style, e.g. `invalid_credentials`);
 * - browser methods (`authClient.*`) THROW an `AuthHttpError`: normalized `code`
 *   and `status`, plus the raw Better Auth body on `.error` (`.error.code` is the
 *   raw code such as `INVALID_OTP`, `.error.status` the raw HTTP status).
 *
 * Pure: no Neon imports, safe in server and client code.
 */

export type AuthErrorKind =
  | "invalid_credentials"
  | "email_not_confirmed"
  | "user_exists"
  | "weak_password"
  | "rate_limited"
  | "network"
  | "invalid_otp"
  | "otp_expired"
  | "too_many_attempts"
  | "invalid_token"
  | "unknown";

export const AUTH_ERROR_MESSAGES: Record<AuthErrorKind, string> = {
  invalid_credentials: "Wrong email or password.",
  email_not_confirmed: "Verify your email to continue. We sent you a new code.",
  user_exists: "An account with this email already exists.",
  weak_password: "Use a password between 8 and 128 characters.",
  rate_limited: "Too many attempts, try again shortly.",
  network: "Couldn't reach the server. Check your connection and try again.",
  invalid_otp: "That code isn't right.",
  otp_expired: "That code has expired. Send a new one.",
  too_many_attempts: "Too many attempts. Send a new code.",
  invalid_token: "This link has expired or is invalid.",
  unknown: "Something went wrong. Please try again.",
};

type ErrorFields = {
  code?: string;
  status?: number;
  rawCode?: string;
  rawStatus?: number;
  message?: string;
};

function readFields(err: unknown): ErrorFields {
  if (!err || typeof err !== "object") return {};
  const e = err as Record<string, unknown>;
  const raw =
    e.error && typeof e.error === "object"
      ? (e.error as Record<string, unknown>)
      : undefined;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const num = (v: unknown) => (typeof v === "number" ? v : undefined);
  return {
    code: str(e.code),
    status: num(e.status),
    rawCode: str(raw?.code),
    rawStatus: num(raw?.status),
    message: str(e.message),
  };
}

const RAW_CODE_KINDS: Record<string, AuthErrorKind> = {
  INVALID_OTP: "invalid_otp",
  OTP_EXPIRED: "otp_expired",
  TOO_MANY_ATTEMPTS: "too_many_attempts",
  INVALID_TOKEN: "invalid_token",
  EXPIRED_TOKEN: "invalid_token",
  INVALID_EMAIL_OR_PASSWORD: "invalid_credentials",
  INVALID_PASSWORD: "invalid_credentials",
  EMAIL_NOT_VERIFIED: "email_not_confirmed",
  USER_ALREADY_EXISTS: "user_exists",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "user_exists",
  PASSWORD_TOO_SHORT: "weak_password",
  PASSWORD_TOO_LONG: "weak_password",
};

const NORMALIZED_CODE_KINDS: Record<string, AuthErrorKind> = {
  invalid_credentials: "invalid_credentials",
  email_not_confirmed: "email_not_confirmed",
  user_already_exists: "user_exists",
  email_exists: "user_exists",
  weak_password: "weak_password",
  over_request_rate_limit: "rate_limited",
  over_email_send_rate_limit: "rate_limited",
  over_sms_send_rate_limit: "rate_limited",
  // Raw INVALID_TOKEN normalizes to bad_jwt (reset-password with a dead token).
  bad_jwt: "invalid_token",
};

/** Classifies any error from Neon Auth (server result or thrown browser error). */
export function classifyAuthError(err: unknown): AuthErrorKind {
  // fetch() rejecting in the browser (offline, DNS, CORS) is a TypeError.
  if (err instanceof TypeError) return "network";
  const { code, status, rawCode, rawStatus, message } = readFields(err);

  if (code?.startsWith("NETWORK_") || rawCode?.startsWith("NETWORK_")) {
    return "network";
  }
  if (status === 502 || rawStatus === 502) return "network";
  if (status === 429 || rawStatus === 429) return "rate_limited";

  // Raw Better Auth codes are the most specific signal: the normalizer folds
  // OTP errors into generic validation/feature codes.
  if (rawCode && Object.hasOwn(RAW_CODE_KINDS, rawCode))
    return RAW_CODE_KINDS[rawCode];
  if (code && Object.hasOwn(RAW_CODE_KINDS, code)) return RAW_CODE_KINDS[code];
  if (code && Object.hasOwn(NORMALIZED_CODE_KINDS, code))
    return NORMALIZED_CODE_KINDS[code];

  // Newer Better Auth returns USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL (422) for
  // sign-up, which the server normalizer can't map; its message survives.
  if (message && /already exists/i.test(message)) return "user_exists";

  return "unknown";
}

export function authErrorMessage(err: unknown): string {
  return AUTH_ERROR_MESSAGES[classifyAuthError(err)];
}

/** Copy for `?error=` on screens that Neon redirects to after a failed link or OAuth flow. */
export const CALLBACK_ERROR_MESSAGES = {
  expiredLink:
    "This sign-in link has expired or was already used. Request a new one.",
  generic: "We couldn't sign you in that way. Try again or use another method.",
} as const;

export type CallbackError = {
  kind: "expired_link" | "generic";
  message: string;
};

export function callbackErrorMessage(
  param: string | string[] | null | undefined,
): CallbackError | null {
  const value = Array.isArray(param) ? param[0] : param;
  if (!value) return null;
  if (value === "INVALID_TOKEN" || value === "EXPIRED_TOKEN") {
    return {
      kind: "expired_link",
      message: CALLBACK_ERROR_MESSAGES.expiredLink,
    };
  }
  return { kind: "generic", message: CALLBACK_ERROR_MESSAGES.generic };
}

/** Allowlisted `?notice=` values, so the URL can't inject arbitrary copy. */
export const NOTICES = {
  "password-updated": "Password updated. Sign in with your new password.",
} as const;

export function noticeMessage(
  param: string | string[] | null | undefined,
): string | null {
  const value = Array.isArray(param) ? param[0] : param;
  return value && Object.hasOwn(NOTICES, value)
    ? NOTICES[value as keyof typeof NOTICES]
    : null;
}
