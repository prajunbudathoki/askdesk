"use client";

import { useEffect } from "react";

const SELECTOR = ".landing .appear, .landing .hero-photo";

// Settles each element once its entrance animation ends, and forces the final
// state if animations never started (so the page is never left mid-entrance).
export function EntranceMotion() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR));
    const settle = (el: Element) => el.classList.add("is-in");

    // Children (badge star, headline em) animate too and their animationend
    // bubbles up, so only an element's own animation settles it.
    const cleanups = els.map((el) => {
      const onEnd = (e: AnimationEvent) => {
        if (e.target !== el) return;
        settle(el);
        el.removeEventListener("animationend", onEnd);
      };
      el.addEventListener("animationend", onEnd);
      return () => el.removeEventListener("animationend", onEnd);
    });

    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const animating = els.some((el) =>
          el
            .getAnimations()
            .some(
              (a) => a.playState === "running" || a.playState === "finished",
            ),
        );
        if (!animating) els.forEach(settle);
      });
    });

    return () => {
      cancelAnimationFrame(frame);
      for (const cleanup of cleanups) cleanup();
    };
  }, []);

  return null;
}
