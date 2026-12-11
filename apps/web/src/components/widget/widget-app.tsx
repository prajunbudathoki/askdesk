"use client";

import { MessageCircleIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  awaitingAssistant,
  type HostMessage,
  latestTeammateMessageId,
  POLL_CLOSED_MS,
  POLL_OPEN_MS,
  POLL_TYPING_MS,
  parseHostMessage,
  storage,
  TYPING_MAX_MS,
} from "@/lib/widget/runtime/client";
import { COPY, type VisitorConversation } from "@/lib/widget/runtime/messages";
import { accentTextColor, type WidgetSettings } from "@/lib/widget/settings";
import { WidgetPanel } from "./widget-panel";

/** How long to wait for the loader's page details before starting anyway. */
const HOST_WAIT_MS = 1500;

type Session = "starting" | "ready" | "expired" | "error";

export type SendResult = { ok: true } | { ok: false; error: string };

/**
 * The widget inside the iframe: launcher, panel, Visitor session and polling.
 * No realtime yet: open panels poll every 4 s, a closed launcher every 30 s
 * (only while a Conversation is open) to show the unread dot, and every
 * 1.5 s while the Assistant is working on a reply (up to 45 s).
 */
export function WidgetApp({
  workspaceId,
  origin,
  grant,
  settings,
}: {
  workspaceId: string;
  /** The host page origin, checked server-side against Allowed domains. */
  origin: string;
  grant: string;
  settings: WidgetSettings;
}) {
  const accent = settings.accentColor;
  const onAccent = accentTextColor(accent);
  const panelId = useId();

  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [session, setSession] = useState<Session>("starting");
  const [conversations, setConversations] = useState<VisitorConversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [unread, setUnread] = useState(false);

  const openRef = useRef(open);
  const tokenRef = useRef<string | null>(null);
  const hostRef = useRef<HostMessage | null>(null);
  const sessionRef = useRef<Promise<string | null> | null>(null);
  const requestSeq = useRef(0);
  const appliedSeq = useRef(0);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const postToHost = useCallback(
    (message: Record<string, unknown>) => {
      if (window.parent !== window) window.parent.postMessage(message, origin);
    },
    [origin],
  );

  const disable = useCallback(() => {
    setDisabled(true);
    postToHost({ type: "askdesk:disabled" });
  }, [postToHost]);

  /** Exchanges the grant for a visitor token. `fresh` drops the stored one. */
  const startSession = useCallback(
    (fresh: boolean): Promise<string | null> => {
      if (sessionRef.current && !fresh) return sessionRef.current;
      const run = (async () => {
        const host = hostRef.current;
        const stored = fresh ? null : storage.token(workspaceId);
        try {
          const res = await fetch("/api/widget/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              grant,
              token: stored ?? undefined,
              page: host ? { url: host.url, title: host.title } : undefined,
            }),
          });
          if (res.status === 401) {
            setSession("expired");
            return null;
          }
          if (!res.ok) throw new Error(`session ${res.status}`);
          const { token } = (await res.json()) as { token: string };
          storage.setToken(workspaceId, token);
          tokenRef.current = token;
          setSession("ready");
          return token;
        } catch {
          sessionRef.current = null;
          setSession("error");
          return null;
        }
      })();
      sessionRef.current = run;
      return run;
    },
    [grant, workspaceId],
  );

  /** Authenticated fetch. A 401 clears the token and re-runs the session once. */
  const api = useCallback(
    async (path: string, init: RequestInit = {}): Promise<Response | null> => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const token = tokenRef.current ?? (await startSession(attempt > 0));
        if (!token) return null;
        const res = await fetch(path, {
          ...init,
          headers: { ...init.headers, Authorization: `Bearer ${token}` },
        });
        if (res.status === 401 && attempt === 0) {
          storage.setToken(workspaceId, null);
          tokenRef.current = null;
          continue;
        }
        if (res.status === 403) disable();
        return res;
      }
      return null;
    },
    [disable, startSession, workspaceId],
  );

  const apply = useCallback(
    (seq: number, next: VisitorConversation[]) => {
      if (seq < appliedSeq.current) return; // an older poll finished late
      appliedSeq.current = seq;
      setConversations(next);
      const latestTeammate = latestTeammateMessageId(next);
      if (openRef.current) {
        if (latestTeammate) storage.setSeen(workspaceId, latestTeammate);
        setUnread(false);
      } else {
        setUnread(
          !!latestTeammate && latestTeammate !== storage.seen(workspaceId),
        );
      }
    },
    [workspaceId],
  );

  const inFlight = useRef(false);
  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const seq = ++requestSeq.current;
    try {
      const res = await api("/api/widget/conversations");
      if (!res) return;
      if (!res.ok) throw new Error(`conversations ${res.status}`);
      const data = (await res.json()) as {
        conversations: VisitorConversation[];
      };
      apply(seq, data.conversations);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      inFlight.current = false;
      setLoaded(true);
    }
  }, [api, apply]);

  const send = useCallback(
    async (body: string, conversationId?: string): Promise<SendResult> => {
      const seq = ++requestSeq.current;
      try {
        const res = await api("/api/widget/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body, conversationId }),
        });
        if (!res) return { ok: false, error: COPY.sendFailed };
        const data = (await res.json().catch(() => null)) as {
          conversations?: VisitorConversation[];
          message?: string;
        } | null;
        if (res.ok && data?.conversations) {
          apply(seq, data.conversations);
          return { ok: true };
        }
        if (res.status === 404) void refresh();
        return {
          ok: false,
          error:
            data?.message ??
            (res.status === 429 ? COPY.slowDown : COPY.sendFailed),
        };
      } catch {
        return { ok: false, error: COPY.sendFailed };
      }
    },
    [api, apply, refresh],
  );

  // Handshake with the loader: it answers `ready` with the page details.
  useEffect(() => {
    let started = false;
    const begin = () => {
      if (started) return;
      started = true;
      void startSession(false).then((token) => {
        if (token) void refresh();
      });
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== origin) return;
      const host = parseHostMessage(event.data);
      if (!host) return;
      hostRef.current = host;
      setMobile(host.mobile);
      begin();
    };
    window.addEventListener("message", onMessage);
    postToHost({ type: "askdesk:ready" });
    const timer = window.setTimeout(begin, HOST_WAIT_MS);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  }, [origin, postToHost, refresh, startSession]);

  // "… is typing": from the first sight of a Visitor message awaiting the
  // Assistant, for at most TYPING_MAX_MS.
  const awaitingId = awaitingAssistant(conversations, Date.now());
  const [typingFor, setTypingFor] = useState<string | null>(null);
  useEffect(() => {
    setTypingFor(awaitingId);
    if (!awaitingId) return;
    const timer = window.setTimeout(() => setTypingFor(null), TYPING_MAX_MS);
    return () => window.clearTimeout(timer);
  }, [awaitingId]);
  const assistantTyping = typingFor !== null && typingFor === awaitingId;

  // Polling: fastest while the Assistant is typing, fast while open, slow
  // while closed and a Conversation is open.
  const hasOpenConversation = conversations.some((c) => c.state !== "closed");
  useEffect(() => {
    if (session !== "ready" || disabled) return;
    if (!open && !hasOpenConversation) return;
    const poll = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(
      poll,
      assistantTyping ? POLL_TYPING_MS : open ? POLL_OPEN_MS : POLL_CLOSED_MS,
    );
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [assistantTyping, disabled, hasOpenConversation, open, refresh, session]);

  const setPanelOpen = useCallback(
    (next: boolean) => {
      openRef.current = next;
      setOpen(next);
      postToHost({ type: "askdesk:resize", open: next });
      if (next) {
        setUnread(false);
        const latestTeammate = latestTeammateMessageId(conversations);
        if (latestTeammate) storage.setSeen(workspaceId, latestTeammate);
        if (session === "ready") void refresh();
        if (session === "error") void startSession(false);
      } else {
        requestAnimationFrame(() => launcherRef.current?.focus());
      }
    },
    [conversations, postToHost, refresh, session, startSession, workspaceId],
  );

  const retryLoad = useCallback(() => {
    if (session === "expired") window.location.reload();
    else if (session === "error")
      void startSession(false).then((token) => {
        if (token) void refresh();
      });
    else void refresh();
  }, [refresh, session, startSession]);

  if (disabled) return null;
  const fullScreen = open && mobile;

  return (
    <div
      data-mobile={mobile}
      className="group/widget fixed inset-0 overflow-hidden font-sans text-foreground"
    >
      {open && (
        <WidgetPanel
          id={panelId}
          settings={settings}
          accent={accent}
          onAccent={onAccent}
          fullScreen={fullScreen}
          conversations={conversations}
          assistantTyping={assistantTyping}
          status={
            session === "expired"
              ? "expired"
              : session === "error" || (loadError && !loaded)
                ? "error"
                : !loaded
                  ? "loading"
                  : "ready"
          }
          onRetryLoad={retryLoad}
          onSend={send}
          onClose={() => setPanelOpen(false)}
        />
      )}
      {!fullScreen && (
        <button
          ref={launcherRef}
          type="button"
          aria-label={open ? "Close chat" : "Open chat"}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => setPanelOpen(!open)}
          className="absolute right-5 bottom-5 flex size-14 items-center justify-center rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.35)] outline-none transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-105 focus-visible:ring-2 focus-visible:ring-[rgba(186,208,255,0.9)] focus-visible:ring-offset-2 focus-visible:ring-offset-black motion-reduce:transition-none motion-reduce:hover:scale-100"
          style={{ backgroundColor: accent, color: onAccent }}
        >
          {open ? (
            <XIcon aria-hidden className="size-6" />
          ) : (
            <MessageCircleIcon aria-hidden className="size-6" />
          )}
          {unread && !open && (
            <span className="absolute top-0.5 right-0.5 size-3.5 rounded-full border-2 border-black bg-[#ff6467]">
              <span className="sr-only">New reply</span>
            </span>
          )}
        </button>
      )}
    </div>
  );
}
