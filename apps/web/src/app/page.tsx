import type { Metadata } from "next";
import Link from "next/link";
import "@/components/landing/landing.css";
import { EntranceMotion } from "@/components/landing/entrance-motion";
import { instrumentSerif, inter } from "@/components/landing/fonts";
import {
  AvatarsIcon,
  DownloadTileIcon,
  DualPillIcon,
  Sparkle,
} from "@/components/landing/icons";
import { SiteHeader } from "@/components/landing/site-header";

export const metadata: Metadata = {
  title: "Ask Desk — AI Customer Support",
  description:
    "A chat widget that answers from the docs you upload, and hands off to your team when it can't.",
};

const HERO_VIDEO =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260818_072341_50851634-bbc3-4c33-9acc-7647d4db44aa.mp4";

const delay = (d: number) => ({ "--d": `${d}s` }) as React.CSSProperties;

export default function Home() {
  return (
    <div className={`landing ${inter.variable} ${instrumentSerif.variable}`}>
      <div className="grain" aria-hidden="true" />
      <video
        className="hero-photo"
        src={HERO_VIDEO}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        tabIndex={-1}
        aria-hidden="true"
      />

      <div className="landing-page">
        <SiteHeader />

        <main className="hero" id="top">
          <div className="hero-copy">
            <span className="badge appear appear--pop" style={delay(0.22)}>
              <Sparkle className="badge-star" />
              AI Customer Support
            </span>

            <h1>
              <span className="headline-line">
                <span
                  className="headline-inner appear appear--mask"
                  style={delay(0.42)}
                >
                  Answer visitors <em>instantly</em>
                </span>
              </span>
              <span className="headline-line">
                <span
                  className="headline-inner appear appear--mask"
                  style={delay(0.62)}
                >
                  from your own docs.
                </span>
              </span>
            </h1>

            <p className="lede appear appear--soft" style={delay(0.82)}>
              A chat widget that answers from the docs you upload, and hands off
              to your team when it can&apos;t.
            </p>

            <div className="hero-actions">
              <Link
                href="/dashboard"
                className="btn btn-solid appear appear--btn"
                style={delay(0.96)}
              >
                Start for Free
              </Link>
              <a
                href="#demo"
                className="btn btn-ghost appear appear--side"
                style={delay(1.1)}
              >
                See it in action
              </a>
            </div>
          </div>
        </main>

        <footer className="stats">
          <span className="stat appear appear--stat" style={delay(1.12)}>
            <DualPillIcon className="stat-icon" />
            Answers only from your docs
          </span>
          <span className="stat appear appear--stat" style={delay(1.28)}>
            <DownloadTileIcon className="stat-icon" />
            Live on your site in minutes
          </span>
          <span className="stat appear appear--stat" style={delay(1.44)}>
            <AvatarsIcon className="stat-icon-wide" />
            Your team takes over when it matters
          </span>
        </footer>
      </div>

      <EntranceMotion />
    </div>
  );
}
