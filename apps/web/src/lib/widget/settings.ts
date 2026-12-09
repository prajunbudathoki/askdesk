import { z } from "zod";

export const ASSISTANT_NAME_MAX = 40;
export const GREETING_MAX = 200;

/** Accent choices. White is the default (DESIGN §2 Widget accent). */
export const ACCENTS = [
  { hex: "#ffffff", name: "White" },
  { hex: "#2563eb", name: "Blue" },
  { hex: "#4f46e5", name: "Indigo" },
  { hex: "#7c3aed", name: "Violet" },
  { hex: "#db2777", name: "Pink" },
  { hex: "#dc2626", name: "Red" },
  { hex: "#ea580c", name: "Orange" },
  { hex: "#16a34a", name: "Green" },
] as const;

export type WidgetSettings = {
  assistantName: string;
  accentColor: string;
  greeting: string;
};

export const DEFAULT_WIDGET_SETTINGS: WidgetSettings = {
  assistantName: "Assistant",
  accentColor: "#ffffff",
  greeting: "Hi there! How can we help you today?",
};

export const widgetSettingsSchema = z.object({
  assistantName: z
    .string({ error: "Give the Assistant a name." })
    .trim()
    .min(1, { error: "Give the Assistant a name." })
    .max(ASSISTANT_NAME_MAX, {
      error: `Use ${ASSISTANT_NAME_MAX} characters or fewer.`,
    }),
  accentColor: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^#[0-9a-f]{6}$/, { error: "Pick an accent color." }),
  greeting: z
    .string({ error: "Write a greeting." })
    .trim()
    .min(1, { error: "Write a greeting." })
    .max(GREETING_MAX, { error: `Use ${GREETING_MAX} characters or fewer.` }),
});

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const DARK_TEXT = "#111111";
const LIGHT_TEXT = "#ffffff";

/** Black or white text, whichever reads better on `accent` (DESIGN §2). */
export function accentTextColor(accent: string): string {
  const l = luminance(accent);
  return contrast(l, luminance(DARK_TEXT)) >= contrast(l, luminance(LIGHT_TEXT))
    ? DARK_TEXT
    : LIGHT_TEXT;
}

/** "Blue, with white text so it stays readable." */
export function accentDescription(accent: string): string {
  const name = ACCENTS.find((a) => a.hex === accent)?.name ?? "Custom";
  const text = accentTextColor(accent) === LIGHT_TEXT ? "white" : "black";
  return `${name}, with ${text} text so it stays readable.`;
}
