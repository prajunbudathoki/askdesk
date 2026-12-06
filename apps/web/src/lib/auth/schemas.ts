import { z } from "zod";

/** Neon Auth (Better Auth) enforces 8–128 characters for passwords. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const NAME_MAX = 80;
export const OTP_LENGTH = 6;

export const emailSchema = z
  .string({ error: "Enter your email." })
  .trim()
  .min(1, "Enter your email.")
  .max(254, "Enter a valid email address.")
  .pipe(z.email("Enter a valid email address."));

/** For new passwords (sign-up, reset). */
export const newPasswordSchema = z
  .string({ error: "Enter a password." })
  .min(1, "Enter a password.")
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use ${PASSWORD_MAX} characters or fewer.`);

/** For signing in: any non-empty password; the server decides if it's right. */
export const currentPasswordSchema = z
  .string({ error: "Enter your password." })
  .min(1, "Enter your password.")
  .max(PASSWORD_MAX, "Wrong email or password.");

export const nameSchema = z
  .string({ error: "Enter your name." })
  .trim()
  .min(1, "Enter your name.")
  .max(NAME_MAX, `Use ${NAME_MAX} characters or fewer.`);

export const otpSchema = z
  .string({ error: "Enter the 6-digit code." })
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code.");

export const signInSchema = z.object({
  email: emailSchema,
  password: currentPasswordSchema,
});

export const signUpSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const magicLinkSchema = z.object({
  email: emailSchema,
  name: nameSchema.optional(),
});

export const verifyEmailSchema = z.object({
  email: emailSchema,
  otp: otpSchema,
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z
      .string({ error: "Confirm your new password." })
      .min(1, "Confirm your new password."),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match.",
  });

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

/** First error message per field, for showing under each input. */
export function firstFieldErrors<K extends string>(
  error: z.ZodError,
): FieldErrors<K> {
  const out: FieldErrors<K> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in out)) {
      out[key as K] = issue.message;
    }
  }
  return out;
}

/** FormData value as a string ("" when missing or a File). */
export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}
