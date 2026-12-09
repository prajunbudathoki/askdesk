"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** The install line with a Copy button. */
export function InstallSnippet({ snippet }: { snippet: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setFailed(false);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="relative overflow-hidden rounded-md border bg-background">
        <pre className="whitespace-pre-wrap break-all px-4 py-3 pr-24 font-mono text-[13px] leading-relaxed text-stat">
          <code>{snippet}</code>
        </pre>
        <Button
          type="button"
          variant="glass"
          size="sm"
          onClick={copy}
          className="absolute top-2 right-2"
          aria-label={copied ? "Copied" : "Copy snippet"}
        >
          {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p aria-live="polite" className="text-muted-foreground text-xs">
        {failed
          ? "Couldn't copy. Select the line and copy it manually."
          : "Paste it before the closing </body> tag on every page that should show the widget."}
      </p>
    </div>
  );
}
