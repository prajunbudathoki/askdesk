"use client";

import { useEffect } from "react";

/**
 * Rendered when the widget may not start here (unknown Workspace, or a page
 * outside the Allowed domains). Tells the loader to remove the iframe; the
 * message carries no data, so any target origin is fine.
 */
export function WidgetDisabled() {
  useEffect(() => {
    if (window.parent !== window)
      window.parent.postMessage({ type: "askdesk:disabled" }, "*");
  }, []);
  return null;
}
