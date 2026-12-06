import type { Metadata } from "next";
import { inter } from "@/components/landing/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ask Desk",
  description:
    "Customer support chat that answers from your own knowledge, or hands off to your team.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} dark h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
