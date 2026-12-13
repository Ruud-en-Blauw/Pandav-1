"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Check, RotateCcw } from "lucide-react";
import { CheckDraw } from "@/components/motion/CheckDraw";
import {
  diffBriefs,
  followUpDepth,
  nextPoint,
  reducer,
  shouldStopInterview,
  type AiRequestState,
  type InterviewLoopState,
  type QuestionType,
} from "@/engine";
import { QuestionResponseSchema, FollowupResponseSchema } from "@/engine/api";
import { useBrief } from "@/engine/store/BriefProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GlassButton } from "@/components/glass/GlassButton";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useOptionalToast } from "@/components/ui/Toast";
import { STATUS_LABEL, StatusChip } from "@/components/feedback/StatusChip";

function friendlyError(code: string): string {
  if (code === "AI_TIMEOUT" || code === "AbortError") {
    return "The AI took too long. Try again.";
  }
  if (code === "AI_INVALID") {
    return "Got an unexpected answer. Try again.";
  }
  return "Something went wrong. Try again.";
}

const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  pin_down: "Pin down",
  cut: "Keep or cut",
  lock_or_flex: "Lock or flex",
  done: "Done",
  follow_up: "Follow-up",
};

type QuestionResponse =
  | {
      text: string;
      why: string;
      quickReplies: string[];
      type: QuestionType;
    }
  | {
      error: { code: string; message: string };
    };

export function InterviewThread({
  onActivePointChange,
}: {
  onActivePointChange: (pointId: string | null) => void;
}) {
  const { brief, dispatch, skippedIds, skip, unskip } = useBrief();
  const toast = useOptionalToast();
  const [answerText, setAnswerText] = useState("");
  const [pending, setPending] = useState<{ id: string; at: string } | null>(null);
  const submitting = Boolean(pending);
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null
  );
  const [changeLine, setChangeLine] = useState<string | null>(null);
  const [lastSkippedId, setLastSkippedId] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [confirmStopOpen, setConfirmStopOpen] = useState(false);
  const [keepRefining, setKeepRefining] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [selectedReply, setSelectedReply] = useState<string | null>(null);
  const replyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const answerRef = useRef<HTMLInputElement | null>(null);
  const shouldFocusRef = useRef(false);

  const currentQuestion =
    brief.questions.find((q) => q.askedTo === "me" && !q.answer && !skippedIds.includes(q.pointId) &&
      brief.points.some(p => p.id === q.pointId && (p.status === "unclear" || p.status === "missing"))) ?? null;

  const autoStopped = !keepRefining && shouldStopInterview(brief);
  const candidatePoint = currentQuestion
    ? null
    : nextPoint(brief, skippedIds);
  const isStopped =
    stopped || autoStopped || (!currentQuestion && !candidatePoint);
  const loopState: InterviewLoopState = isStopped
    ? stopped
      ? "stopped"
      : "complete"
    : currentQuestion
      ? "asking"
      : "idle";
  const aiRequestState: AiRequestState =
    loadingQuestion || submitting
      ? { status: "loading" }
      : error
        ? { status: "error", error: error.message }
        : { status: "idle" };
  void loopState;
  void aiRequestState;

  useEffect(() => {
    if (shouldFocusRef.current && currentQuestion) {
      shouldFocusRef.current = false;
      answerRef.current?.focus({ preventScroll: true });
    }
  }, [currentQuestion]);

  useEffect(() => {
    onActivePointChange(currentQuestion?.pointId ?? null);
  }, [currentQuestion?.pointId, onActivePointChange]);

  useEffect(() => {
    if (currentQuestion || submitting || stopped || autoStopped || !candidatePoint) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);

    setLoadingQuestion(true);
    setError(null);

    const answered = brief.questions.filter((q) => Boolean(q.answer));

    fetch("/api/question", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        point: candidatePoint,
        context: {
          request: brief.request,
          answered,
        },
      }),
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as
          | QuestionResponse
          | null;
        if (!res.ok || !data || "error" in data) {
          const code =
            data && "error" in data ? data.error.code : `HTTP_${res.status}`;
          const message =
            data && "error" in data
              ? data.error.message
              : "Failed to load question.";
          setError({ code, message });
          return;
        }
        if (controller.signal.aborted) return;
        if (!QuestionResponseSchema.safeParse(data).success) {
          setError({ code: "AI_INVALID", message: "Invalid question." });
          return;
        }
        dispatch({
          type: "ADD_QUESTION",
          base: brief,
          question: {
            id: `Q${brief.questions.length + 1}`,
            pointId: candidatePoint.id,
            type: data.type,
            text: data.text,
            why: data.why,
            quickReplies: data.quickReplies,
            askedTo: "me",
          },
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted && !timedOut) return;
        const code = timedOut
          ? "AI_TIMEOUT"
          : err instanceof Error
            ? err.name
            : "NETWORK_ERROR";
        setError({
          code,
          message: "Could not reach the question service.",
        });
      })
      .finally(() => {
        clearTimeout(timeoutId);
        if (abortRef.current === controller) {
          setLoadingQuestion(false);
        }
      });

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    currentQuestion,
    stopped,
    autoStopped,
    candidatePoint,
    brief,
    submitting,
    dispatch,
    retryCount,
  ]);

  const submitAnswer = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim();
      if (!currentQuestion || submitting || !trimmed) return;

      const before = brief;
      const at = new Date().toISOString();
      const action = {
        type: "ANSWER_QUESTION" as const,
        questionId: currentQuestion.id,
        answer: rawText,
        base: brief,
        at,
      };

      const after = reducer(before, action);
      if (after === before) return;
      dispatch(action);
      const diff = diffBriefs(before, after, currentQuestion.pointId);

      if (diff.changed) {
        setChangeLine(
          `${diff.pointId} ${STATUS_LABEL[diff.statusBefore]} → ${STATUS_LABEL[diff.statusAfter]} · Clarity ${Math.round(diff.clarityBefore * 100)}% → ${Math.round(diff.clarityAfter * 100)}%`
        );
      } else {
        setChangeLine("Noted, nothing changed.");
      }
      setAnswerText("");
      shouldFocusRef.current = true;

      setSelectedReply(null);
      const target = after.points.find(p => p.id === currentQuestion.pointId);
      if (target?.status === "unclear" && followUpDepth(after.questions, target.id) < 2) {
        setPending({ id: currentQuestion.id, at });
      }
    },
    [currentQuestion, submitting, brief, dispatch]
  );

  // Wait for the committed answer. Cancellation and snapshot identity guard delayed responses.
  useEffect(() => {
    if (!pending) return;
    const question = brief.questions.find(q => q.id === pending.id);
    if (stopped || !question?.answer || question.answeredAt !== pending.at || brief.updatedAt !== pending.at) {
      setPending(null);
      return;
    }
    const controller = new AbortController();
    const unavailable = () => setChangeLine(line => (line ?? "") + " Follow-up unavailable.");
    fetch("/api/followup", {
      method: "POST", signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, answer: question.answer }),
    }).then(async res => {
      const data = FollowupResponseSchema.safeParse(await res.json());
      if (controller.signal.aborted) return;
      if (!res.ok || !data.success) return unavailable();
      if (data.data.followUp) {
        dispatch({
          type: "ADD_QUESTION", base: brief,
          question: {
            ...data.data.followUp, id: "Q" + (brief.questions.length + 1),
            pointId: question.pointId, type: "follow_up", askedTo: "me",
          },
        });
      }
    }).catch(() => {
      if (!controller.signal.aborted) unavailable();
    }).finally(() => {
      if (!controller.signal.aborted) setPending(null);
    });
    return () => controller.abort();
  }, [pending, brief, dispatch, stopped]);

  useEffect(
    () => () => {
      if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    },
    []
  );

  // Show the pressed/selected state for a beat before the answer advances the thread.
  const pickReply = (reply: string) => {
    if (submitting || selectedReply) return;
    setSelectedReply(reply);
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    replyTimerRef.current = setTimeout(() => void submitAnswer(reply), reduced ? 0 : 160);
  };

  const handleAskClient = useCallback(() => {
    if (!currentQuestion || submitting) return;
    dispatch({ type: "ASK_CLIENT", questionId: currentQuestion.id });
    setChangeLine(
      `${currentQuestion.pointId} moved to On hold and added to the client list.`
    );
  }, [currentQuestion, submitting, dispatch]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && event.code === "KeyA" && currentQuestion && !isStopped) {
        event.preventDefault();
        handleAskClient();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentQuestion, isStopped, handleAskClient]);

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitAnswer(answerText);
  };

  const earlierQuestions = brief.questions.filter(
    (q) =>
      q.id !== currentQuestion?.id &&
      (Boolean(q.answer) || q.askedTo === "client")
  );

  const currentPoint = currentQuestion
    ? brief.points.find((p) => p.id === currentQuestion.pointId) ?? null
    : null;

  const counts = {
    confirmed: brief.points.filter((p) => p.status === "confirmed").length,
    unclear: brief.points.filter((p) => p.status === "unclear").length,
    missing: brief.points.filter((p) => p.status === "missing").length,
    on_hold: brief.points.filter((p) => p.status === "on_hold").length,
  };

  const mustOpen = brief.points.filter(
    (p) =>
      p.priority === "must" &&
      (p.status === "unclear" || p.status === "missing")
  ).length;

  const handleSkipPoint = useCallback(
    (pointId: string) => {
      shouldFocusRef.current = true;
      skip(pointId);
      setLastSkippedId(pointId);
      setChangeLine(`Skipped ${pointId}.`);
      toast?.show(`Skipped ${pointId}`, {
        action: {
          label: "Undo",
          onClick: () => {
            unskip?.(pointId);
            setLastSkippedId(null);
            setChangeLine(`Restored ${pointId}.`);
          },
        },
      });
    },
    [skip, unskip, toast]
  );

  const handleStopClick = () => {
    if (mustOpen > 0) {
      setConfirmStopOpen(true);
      return;
    }
    setStopped(true);
  };

  return (
    <section
      aria-labelledby="interview-thread-heading"
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="interview-thread-heading"
          className="font-display text-xl font-bold text-foreground"
        >
          Question
        </h2>
        {!isStopped && (
          <GlassButton
            variant="glass"
            className="ml-auto"
            onClick={handleStopClick}
          >
            Stop interview
          </GlassButton>
        )}
      </div>

      {isStopped ? (
        <Card className="stroke-card gap-5 rounded-xl p-6">
          {!stopped && mustOpen === 0 ? <CheckDraw /> : null}
          <div className="flex flex-col gap-1">
            <h3 className="font-sub text-2xl leading-8 font-bold text-foreground">
              {stopped
                ? "Interview stopped"
                : mustOpen > 0
                  ? `Interview finished with ${mustOpen} must points still unclear`
                  : "Brief is ready for review"}
            </h3>
          </div>

          <div className="flex items-end gap-3">
            <p className="font-display text-5xl leading-none font-bold text-foreground">
              {Math.round(brief.clarity * 100)}%
            </p>
            <p className="pb-1 font-sans text-sm text-muted-foreground">
              clarity
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-confirmed-bg p-3 text-confirmed-fg">
              <dt className="font-sans text-sm">Confirmed</dt>
              <dd className="font-display text-2xl font-bold">{counts.confirmed}</dd>
            </div>
            <div className="rounded-lg bg-unclear-bg p-3 text-unclear-fg">
              <dt className="font-sans text-sm">Unclear</dt>
              <dd className="font-display text-2xl font-bold">{counts.unclear}</dd>
            </div>
            <div className="rounded-lg bg-missing-bg p-3 text-missing-fg">
              <dt className="font-sans text-sm">Missing</dt>
              <dd className="font-display text-2xl font-bold">{counts.missing}</dd>
            </div>
            <div className="rounded-lg border border-border bg-background p-3 text-foreground">
              <dt className="font-sans text-sm">On hold</dt>
              <dd className="font-display text-2xl font-bold">{counts.on_hold}</dd>
            </div>
          </dl>

          {brief.clientQuestions.length > 0 && (
            <div className="rounded-lg bg-secondary p-4 text-secondary-foreground">
              <h4 className="font-sub text-lg font-bold">Client questions</h4>
              <ol className="mt-2 list-decimal space-y-1 pl-5 font-sans text-sm">
                {brief.clientQuestions.map((cq, idx) => (
                  <li key={`${cq}-${idx}`}>{cq}</li>
                ))}
              </ol>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <GlassButton variant="primary" href="/interview#handoff">
              Hand-off
            </GlassButton>
            <GlassButton variant="glass" href="/readback">
              Continue to read-back
            </GlassButton>
            <GlassButton variant="glass" href="/dashboard">
              Dashboard
            </GlassButton>
            <GlassButton
              variant="glass"
              onClick={() => {
                setStopped(false);
                setKeepRefining(true);
              }}
            >
              Keep refining
            </GlassButton>
          </div>
        </Card>
      ) : error ? (
        <Card role="alert" className="stroke-card gap-4 p-6">
          <p className="font-sans text-base text-foreground">
            We couldn&apos;t load the next question. Your answers are saved.
          </p>
          <p className="font-sans text-sm text-muted-foreground">
            {friendlyError(error.code)}
          </p>
          <details className="font-sans text-xs text-muted-foreground">
            <summary className="cursor-pointer">Details</summary>
            <span>Code: {error.code}</span>
          </details>
          <div className="flex flex-wrap gap-2">
            <GlassButton
              variant="primary"
              onClick={() => {
                setError(null);
                setRetryCount((n) => n + 1);
              }}
            >
              Retry
            </GlassButton>
            {candidatePoint && (
              <GlassButton
                variant="glass"
                onClick={() => {
                  setError(null);
                  skip(candidatePoint.id);
                }}
              >
                Skip this question
              </GlassButton>
            )}
          </div>
        </Card>
      ) : loadingQuestion && !currentQuestion ? (
        <Card aria-busy="true" className="stroke-card gap-4 p-6">
          <span className="sr-only">Loading next question…</span>
          <Skeleton aria-hidden="true" className="h-6 w-28" />
          <Skeleton aria-hidden="true" className="h-8 w-full" />
          <Skeleton aria-hidden="true" className="h-8 w-3/4" />
          <Skeleton aria-hidden="true" className="h-4 w-2/3" />
          <div aria-hidden="true" className="flex flex-col gap-2">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        </Card>
      ) : currentQuestion ? (
        <Card
          key={currentQuestion.id}
          className="stroke-card animate-[rise-in_180ms_cubic-bezier(0.2,0.8,0.2,1)_both] gap-4 rounded-xl p-6 motion-reduce:animate-none"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              {QUESTION_TYPE_LABEL[currentQuestion.type]}
            </Badge>
            {currentPoint && (
              <StatusChip
                status={currentPoint.status}
                pulseKey={currentPoint.status}
              />
            )}
          </div>

          <h3 className="font-sub text-2xl leading-8 font-bold text-foreground">
            {currentQuestion.text}
          </h3>
          <p className="font-sans text-sm leading-5 text-muted-foreground">
            Why I&apos;m asking: {currentQuestion.why}
          </p>

          {currentQuestion.quickReplies.length > 0 && (
            <div className="flex flex-col gap-2">
              {currentQuestion.quickReplies.map((reply) => (
                <GlassButton
                  key={reply}
                  variant="glass"
                  disabled={submitting && selectedReply !== reply}
                  className={`w-full justify-start px-4 ${
                    selectedReply === reply ? "scale-[0.98] ring-2 ring-ring" : ""
                  }`}
                  onClick={() => pickReply(reply)}
                >
                  {selectedReply === reply ? (
                    <Check aria-hidden="true" className="size-4" />
                  ) : null}
                  {reply}
                </GlassButton>
              ))}
            </div>
          )}

          <form
            key={currentQuestion.id}
            onSubmit={handleFormSubmit}
            className="flex flex-col gap-2"
          >
            <label
              htmlFor="interview-answer"
              className="font-sub text-sm font-medium text-foreground"
            >
              Your answer
            </label>
            <Input
              id="interview-answer"
              ref={answerRef}
              type="text"
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              disabled={submitting}
              placeholder="Type your answer and press Enter"
              aria-describedby="interview-answer-help"
            />
            <p
              id="interview-answer-help"
              className="font-sans text-sm text-muted-foreground"
            >
              {answerText.trim()
                ? "Press Enter to submit."
                : "Type an answer to continue."}
            </p>
            <div>
              <GlassButton
                type="submit"
                variant="primary"
                disabled={submitting || !answerText.trim()}
              >
                {submitting ? "Saving…" : "Submit answer"}
              </GlassButton>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              aria-keyshortcuts="Alt+A"
              onClick={handleAskClient}
            >
              Ask the client
              <kbd className="hidden rounded border border-border px-1.5 font-sans text-xs text-muted-foreground md:inline [@media(hover:none)]:hidden">
                ⌥A
              </kbd>
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={() => handleSkipPoint(currentQuestion.pointId)}
            >
              Skip this question
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <p
          role="status"
          aria-live="polite"
          className={
            changeLine
              ? "rounded-full bg-secondary px-3.5 py-1.5 font-sans text-sm text-secondary-foreground"
              : "sr-only"
          }
        >
          {changeLine ?? ""}
        </p>
        {lastSkippedId && skippedIds.includes(lastSkippedId) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              unskip?.(lastSkippedId);
              setLastSkippedId(null);
              setChangeLine(`Restored ${lastSkippedId}.`);
            }}
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            Undo skip
          </Button>
        ) : null}
      </div>

      {earlierQuestions.length > 0 && (
        <Accordion className="bg-card">
          <AccordionItem value="earlier">
            <AccordionTrigger className="min-h-11 font-sans text-sm text-foreground">
              Earlier questions ({earlierQuestions.length})
            </AccordionTrigger>
            <AccordionContent>
              <ul className="flex flex-col gap-4">
                {earlierQuestions.map((q) => (
                  <li key={q.id}>
                    <p className="font-sub text-base leading-6 font-bold text-foreground">
                      {q.text}
                    </p>
                    <p className="font-sans text-base leading-6 text-foreground">
                      {q.askedTo === "client" ? q.answer || "Queued for client" : q.answer}
                    </p>
                    {q.askedTo === "client" && !q.answer && (
                      <form className="mt-2 space-y-2" onSubmit={event => {
                        event.preventDefault();
                        const answer = new FormData(event.currentTarget).get("answer");
                        if (typeof answer === "string" && answer.trim()) {
                          dispatch({ type: "ANSWER_QUESTION", questionId: q.id, answer,
                            at: new Date().toISOString(), base: brief });
                        }
                      }}>
                        <label htmlFor={`client-reply-${q.id}`} className="block font-sub text-sm font-medium text-foreground">
                          Client reply
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <Input
                            id={`client-reply-${q.id}`}
                            name="answer"
                            required
                            maxLength={2000}
                            placeholder="Record what the client replied"
                            aria-label={`Client reply to ${q.text}`}
                            className="flex-1"
                          />
                          <Button type="submit" variant="primary">Record client reply</Button>
                        </div>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}

      <Dialog open={confirmStopOpen} onOpenChange={setConfirmStopOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Stop interview early?</DialogTitle>
            <DialogDescription>
              {mustOpen} must-have {mustOpen === 1 ? "point is" : "points are"} still unclear or
              missing. You can stop now and come back later, or keep going to reach the 80% clarity
              target.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmStopOpen(false)}>
              Keep going
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setConfirmStopOpen(false);
                setStopped(true);
              }}
            >
              Stop interview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
