"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "./icons";

const NAV = [
  { label: "Benefits", href: "#benefits", appear: "appear--scale", d: 0.16 },
  {
    label: "How It Works",
    href: "#how-it-works",
    appear: "appear--soft",
    d: 0.28,
  },
  { label: "FAQs", href: "#faqs", appear: "appear--scale", d: 0.4 },
  { label: "Beta", href: "#beta", appear: "appear--soft", d: 0.52 },
] as const;

const delay = (d: number) => ({ "--d": `${d}s` }) as React.CSSProperties;

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.classList.toggle("menu-open", open);
    return () => document.body.classList.remove("menu-open");
  }, [open]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 901px)");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onResize = () => desktop.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onResize);
    };
  }, []);

  return (
    <>
      <div
        className="menu-backdrop"
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />
      <header className="header">
        <a
          href="#top"
          aria-label="Ask Desk"
          className="logo appear appear--scale"
          style={delay(0.08)}
        >
          <LogoMark className="logo-mark" />
          <span>
            Ask<span className="logo-suffix"> Desk</span>
          </span>
        </a>

        <nav id="site-nav" aria-label="Primary" className="site-nav">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={`nav-pill appear ${item.appear}`}
              style={delay(item.d)}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <Link
          href="/auth/sign-up"
          className="btn btn-solid header-cta appear appear--scale"
          style={delay(0.34)}
        >
          Start for Free
        </Link>

        <button
          type="button"
          className="burger appear appear--scale"
          style={delay(0.34)}
          aria-controls="site-nav"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>
      </header>
    </>
  );
}
