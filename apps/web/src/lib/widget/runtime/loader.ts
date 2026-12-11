/**
 * The `/widget.js` loader a business pastes into its site (install snippet).
 *
 * Plain ES2017 with no dependencies. It injects one fixed iframe pointing at
 * `/embed/{workspaceId}` on the app origin (taken from the script's own src)
 * and resizes it when the iframe asks. Messages are only accepted from that
 * iframe on the app origin, and only sent to the app origin.
 *
 * Protocol (`type` field):
 * - iframe → host: `askdesk:ready`, `askdesk:resize { open }`, `askdesk:disabled`
 * - host → iframe: `askdesk:host { mobile, url, title }`
 */

/** Phones get a full-screen panel (DESIGN §8). */
export const MOBILE_MAX_WIDTH = 480;

export type FrameStyle = {
  width: string;
  height: string;
  top: string;
  left: string;
};

/**
 * The iframe's size. Closed: just the launcher. Open: a 380 × 600 panel with
 * the launcher under it, or the whole screen on phones. Self-contained: it
 * is serialized into the loader with `toString()`.
 */
export function frameStyle(open: boolean, viewportWidth: number): FrameStyle {
  if (!open)
    return { width: "96px", height: "96px", top: "auto", left: "auto" };
  if (viewportWidth <= 480)
    return { width: "100%", height: "100%", top: "0", left: "0" };
  return {
    width: "420px",
    height: "min(704px, 100%)",
    top: "auto",
    left: "auto",
  };
}

export function loaderScript(): string {
  return `/* Ask Desk widget loader */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || !script.src) return;
  var workspaceId = script.getAttribute("data-workspace");
  if (!workspaceId) {
    console.warn("[Ask Desk] The widget script needs a data-workspace attribute.");
    return;
  }
  if (window.__askdeskWidgetLoaded) return;
  window.__askdeskWidgetLoaded = true;

  var appOrigin = new URL(script.src).origin;
  var MOBILE_MAX_WIDTH = ${MOBILE_MAX_WIDTH};
  var frameStyle = ${frameStyle.toString()};
  var open = false;

  var frame = document.createElement("iframe");
  frame.id = "askdesk-widget";
  frame.title = "Chat";
  frame.src = appOrigin + "/embed/" + encodeURIComponent(workspaceId);
  frame.setAttribute("allowtransparency", "true");
  var base = {
    position: "fixed",
    right: "0",
    bottom: "0",
    border: "0",
    margin: "0",
    padding: "0",
    background: "transparent",
    // Must match the embed page (dark): a mismatch makes the browser paint
    // the iframe opaque instead of transparent around the launcher.
    colorScheme: "dark",
    zIndex: "2147483647",
    maxWidth: "100%",
    maxHeight: "100%",
    display: "block"
  };
  Object.keys(base).forEach(function (k) { frame.style[k] = base[k]; });

  function apply() {
    var s = frameStyle(open, window.innerWidth);
    Object.keys(s).forEach(function (k) { frame.style[k] = s[k]; });
  }

  function post(message) {
    if (frame.contentWindow) frame.contentWindow.postMessage(message, appOrigin);
  }

  function sendHost() {
    post({
      type: "askdesk:host",
      mobile: window.innerWidth <= MOBILE_MAX_WIDTH,
      url: String(location.href),
      title: String(document.title || "").slice(0, 300)
    });
  }

  window.addEventListener("message", function (event) {
    if (event.origin !== appOrigin || event.source !== frame.contentWindow) return;
    var data = event.data;
    if (!data || typeof data.type !== "string") return;
    if (data.type === "askdesk:ready") {
      sendHost();
    } else if (data.type === "askdesk:resize") {
      open = data.open === true;
      apply();
      sendHost();
    } else if (data.type === "askdesk:disabled") {
      if (frame.parentNode) frame.parentNode.removeChild(frame);
    }
  });

  var pending = false;
  window.addEventListener("resize", function () {
    if (pending) return;
    pending = true;
    window.requestAnimationFrame(function () {
      pending = false;
      apply();
      sendHost();
    });
  });

  function mount() {
    if (document.getElementById("askdesk-widget")) return;
    apply();
    document.body.appendChild(frame);
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
`;
}
