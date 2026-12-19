"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BuddyChatResponseSchema } from "@/ai/schemas";
import { useBrief, useBriefs } from "@/engine/store/BriefProvider";
import { newId } from "@/engine/store/briefCollection";
import type { BuddyAction, BuddyMessage } from "@/engine/types";
import { BuddyMascot } from "./BuddyMascot";
import {
  BUDDY_EMBODIMENTS,
  BUDDY_EMBODIMENT_LABELS,
  BUDDY_PERSONA,
  DEFAULT_BUDDY_EMBODIMENT,
  type BuddyEmbodiment,
} from "./moods";
import { projectBriefForBuddy } from "./projectBrief";
import { timeOfDayGreeting } from "./rules";

const MAX_CHARS = 1000;
const COUNTER_FROM = 800;
const SAFE_POINT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export type BuddyChatFallbackTip = { title: string; body: string } | null;

type ChatError = { message: string };

function errorFor(status: number | null): ChatError {
  if (status === 429) return { message: "Too many questions right now. Wait a moment, then retry." };
  if (status === 504) return { message: "The Buddy took too long to answer. Retry in a moment." };
  if (status !== null && status >= 500) return { message: "The Buddy could not answer. Retry in a moment." };
  if (status === null) return { message: "You look offline, so the Buddy could not answer." };
  return { message: "The Buddy could not read that question. Shorten it and retry." };
}

const KIND_LABEL: Record<BuddyAction["kind"], string> = {
  add_client_question: "Ask the client",
  mark_readback: "Add a correction",
};

function scrollToPoint(pointId: string) {
  const el =
    document.getElementById(`review-point-${pointId}`) ??
    document.querySelector(`[data-point-id="${pointId}"]`);
  if (!el) return false;
  el.scrollIntoView({ block: "center" });
  if (el instanceof HTMLElement) el.focus({ preventScroll: true });
  return true;
}

function ActionCard({
  message,
  action,
  pointText,
}: {
  message: BuddyMessage;
  action: BuddyAction;
  pointText: string | undefined;
}) {
  const { dispatch } = useBrief();
  const [text, setText] = useState(action.text);
  const inputId = `buddy-action-${message.id}-${action.id}`;
  const empty = text.trim().length === 0;

  if (action.status !== "pending") {
    return (
      <li className="rounded-lg border border-border bg-muted px-3 py-2 text-sm text-muted-foreground">
        {action.status === "confirmed" ? "Done" : "Dismissed"}: {action.label}
      </li>
    );
  }

  return (
    <li className="space-y-2 rounded-lg border border-border bg-card p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Suggested: {KIND_LABEL[action.kind]}
      </p>
      <p className="text-sm text-foreground">{action.label}</p>
      {pointText ? (
        <p className="text-xs text-muted-foreground">For point: {pointText}</p>
      ) : null}
      <label htmlFor={inputId} className="block text-sm font-semibold text-foreground">
        Text to save (edit if needed)
      </label>
      <input
        id={inputId}
        type="text"
        value={text}
        maxLength={500}
        onChange={(e) => setText(e.target.value)}
        aria-invalid={empty}
        aria-describedby={empty ? `${inputId}-err` : undefined}
        className="min-h-11 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {empty ? (
        <p id={`${inputId}-err`} className="text-sm text-destructive">
          Add some text before you confirm.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={empty}
          onClick={() =>
            dispatch({
              type: "CONFIRM_BUDDY_ACTION",
              messageId: message.id,
              actionId: action.id,
              questionId: newId(),
              editedText: text !== action.text ? text : undefined,
            })
          }
        >
          Confirm
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            dispatch({ type: "DISMISS_BUDDY_ACTION", messageId: message.id, actionId: action.id })
          }
        >
          Dismiss
        </Button>
      </div>
    </li>
  );
}

export function BuddyChatPanel({
  onClose,
  fallbackTip,
  embodiment = DEFAULT_BUDDY_EMBODIMENT,
  onEmbodimentChange,
  onBusyChange,
  onChatError,
}: {
  onClose: () => void;
  fallbackTip?: BuddyChatFallbackTip;
  embodiment?: BuddyEmbodiment;
  onEmbodimentChange?: (next: BuddyEmbodiment) => void;
  /** True while a chat request is in flight (drives the "thinking" mood). */
  onBusyChange?: (busy: boolean) => void;
  /** Called when a chat request fails (drives the "alert" mood). */
  onChatError?: () => void;
}) {
  const { brief, dispatch } = useBrief();
  const { activeId } = useBriefs();
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<ChatError | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lockRef = useRef(false);
  const briefRef = useRef(brief);
  briefRef.current = brief;

  const cancelInFlight = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    lockRef.current = false;
  }, []);

  // Cancel on unmount and when the active brief switches.
  useEffect(() => {
    setDraft("");
    setPending(null);
    setError(null);
    return () => cancelInFlight();
  }, [activeId, cancelInFlight]);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const hasContent = brief.points.length > 0;
  const loading = pending !== null;

  useEffect(() => {
    onBusyChange?.(loading);
    return () => onBusyChange?.(false);
  }, [loading, onBusyChange]);

  useEffect(() => {
    if (error) onChatError?.();
  }, [error, onChatError]);

  const send = async () => {
    const message = draft.trim();
    if (!message || lockRef.current || !hasContent) return;
    lockRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setPending(message);
    setError(null);
    try {
      const current = briefRef.current;
      const { brief: projected, history } = projectBriefForBuddy(current, current.buddyChat, message);
      const res = await fetch("/api/buddy-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: projected, message, history }),
        signal: controller.signal,
      });
      if (!res.ok) {
        setError(errorFor(res.status));
        return;
      }
      const parsed = BuddyChatResponseSchema.safeParse(await res.json());
      if (!parsed.success) {
        setError(errorFor(502));
        return;
      }
      if (controller.signal.aborted) return;
      const data = parsed.data;
      const now = new Date().toISOString();
      const seen = new Set<string>();
      const actions: BuddyAction[] = data.suggestedActions
        .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
        .map((a) => ({ ...a, status: "pending" as const }));
      dispatch({
        type: "APPEND_BUDDY_MESSAGE",
        message: { id: newId(), role: "user", content: message, createdAt: now },
      });
      dispatch({
        type: "APPEND_BUDDY_MESSAGE",
        message: {
          id: newId(),
          role: "assistant",
          content: data.reply,
          citations: data.citations,
          suggestedActions: actions,
          createdAt: now,
        },
      });
      setDraft("");
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
      setError(errorFor(null));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        lockRef.current = false;
        setPending(null);
      }
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab") return;
    const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !panelRef.current?.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !panelRef.current?.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };

  const messages = brief.buddyChat;
  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id;
  const pointById = new Map(brief.points.map((p) => [p.id, p]));
  const counterVisible = draft.length >= COUNTER_FROM;
  const greeting = useMemo(() => timeOfDayGreeting(new Date()), []);

  return (
    <section
      ref={panelRef}
      role="region"
      aria-label="Buddy chat"
      data-buddy-chat=""
      onKeyDown={onKeyDown}
      className="fixed inset-x-0 bottom-0 z-40 flex max-h-[75dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-card text-card-foreground shadow-lg motion-reduce:transition-none sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-96 sm:rounded-2xl"
    >
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h2 className="font-sub text-base font-semibold text-foreground">Ask the Buddy</h2>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={messages.length === 0}
            onClick={() => dispatch({ type: "CLEAR_BUDDY_CHAT" })}
          >
            Clear chat
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onClose} aria-label="Close chat">
            Close
          </Button>
        </div>
      </header>

      {onEmbodimentChange ? (
        <div
          role="radiogroup"
          aria-label={`Choose how ${BUDDY_PERSONA.name} looks`}
          className="flex items-center gap-1 border-b border-border px-3 py-1"
        >
          <span className="pr-1 text-xs font-semibold text-muted-foreground">Look</span>
          {BUDDY_EMBODIMENTS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={embodiment === id}
              aria-label={BUDDY_EMBODIMENT_LABELS[id]}
              title={BUDDY_EMBODIMENT_LABELS[id]}
              onClick={() => onEmbodimentChange(id)}
              className={`inline-flex size-11 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                embodiment === id ? "border-primary bg-accent" : "border-transparent hover:bg-elevated"
              }`}
            >
              <BuddyMascot embodiment={id} mood="idle" className="size-7" />
            </button>
          ))}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 select-text">
        {!hasContent ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">{greeting}</p>
            <p className="text-sm text-muted-foreground">
              The Buddy answers from your brief. Add a client request first.
            </p>
            <Link
              href="/intake"
              className="inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Add a client request
            </Link>
          </div>
        ) : messages.length === 0 && !loading ? (
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">{greeting}</p>
            <p className="text-sm text-muted-foreground">
              Ask what is unclear, what to ask the client, or where a requirement came from.
            </p>
          </div>
        ) : null}

        {messages.map((m) => {
          const isLatest = m.id === lastAssistantId;
          return (
            <div
              key={m.id}
              className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
            >
              <div
                {...(isLatest ? { "aria-live": "polite" as const } : {})}
                className={
                  m.role === "user"
                    ? "max-w-[85%] rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground"
                    : "w-full space-y-2 rounded-xl border border-border bg-elevated px-3 py-2 text-sm text-foreground"
                }
              >
                <p className="whitespace-pre-wrap break-words">{m.content}</p>
                {m.citations && m.citations.length > 0 ? (
                  <ul className="space-y-1.5" aria-label="Sources">
                    {m.citations.map((c, i) => {
                      const point = pointById.get(c.pointId);
                      const linkable = Boolean(point) && SAFE_POINT_ID_RE.test(c.pointId);
                      return (
                        <li key={`${c.pointId}-${i}`} className="text-xs text-muted-foreground">
                          <blockquote className="break-words border-l-2 border-border pl-2">
                            {c.quote}
                          </blockquote>
                          {linkable ? (
                            <Link
                              href={`/review#review-point-${c.pointId}`}
                              onClick={(e) => {
                                if (scrollToPoint(c.pointId)) e.preventDefault();
                              }}
                              className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              Go to point: {point?.text}
                            </Link>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {m.suggestedActions && m.suggestedActions.length > 0 ? (
                  <ul className="space-y-2" aria-label="Suggested actions">
                    {m.suggestedActions.map((a) => (
                      <ActionCard
                        key={a.id}
                        message={m}
                        action={a}
                        pointText={pointById.get(a.pointId)?.text}
                      />
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          );
        })}

        {pending ? (
          <>
            <div className="flex justify-end">
              <p className="max-w-[85%] break-words rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground">
                {pending}
              </p>
            </div>
            <p className="text-sm text-muted-foreground" role="status">
              Buddy is thinking...
            </p>
          </>
        ) : null}
      </div>

      <form
        className="space-y-2 border-t border-border px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {error ? (
          <div role="alert" className="space-y-1 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <p className="text-destructive">{error.message} Your question is still below.</p>
            {fallbackTip ? (
              <p className="text-foreground">
                <span className="font-semibold">{fallbackTip.title}.</span> {fallbackTip.body}
              </p>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={() => void send()} disabled={loading}>
              Retry
            </Button>
          </div>
        ) : null}
        <label htmlFor="buddy-chat-input" className="block text-sm font-semibold text-foreground">
          Your question
        </label>
        <textarea
          id="buddy-chat-input"
          ref={textareaRef}
          value={draft}
          maxLength={MAX_CHARS}
          rows={2}
          disabled={!hasContent}
          onChange={(e) => setDraft(e.target.value)}
          aria-describedby={counterVisible ? "buddy-chat-count" : undefined}
          className="min-h-11 w-full resize-none rounded-md border border-input bg-card px-3 py-2 text-base text-foreground select-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        />
        <div className="flex items-center justify-between gap-2">
          <span
            id="buddy-chat-count"
            className="text-sm text-muted-foreground"
            hidden={!counterVisible}
          >
            {draft.length}/{MAX_CHARS}
          </span>
          <Button
            type="submit"
            aria-busy={loading}
            aria-disabled={loading || draft.trim().length === 0 || !hasContent}
            disabled={loading || draft.trim().length === 0 || !hasContent}
            className="ml-auto min-w-24"
          >
            {loading ? "Sending" : "Send"}
          </Button>
        </div>
      </form>
    </section>
  );
}
