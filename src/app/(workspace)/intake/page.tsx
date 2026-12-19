"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil, ShieldCheck, Sparkles, X } from "lucide-react";
import { SAMPLE_BRIEF, useBrief, useBriefs } from "@/engine/store/BriefProvider";
import { ExtractResponseSchema } from "@/engine/api";
import { tryApplyAction } from "@/engine/reducer";
import type { Brief, Point } from "@/engine/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorState, type ApiErrorCode } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/Toast";
import { GlassButton } from "@/components/glass/GlassButton";
import { PageHeader } from "../_components/PageHeader";

/** Below this many characters the request is too thin to analyse. */
const MIN_LENGTH = 20;
const MAX_LENGTH = 8000;

const FIELDS = [
  {
    key: "who",
    label: "Who",
    hint: "Client or business name (shown as the card title on your dashboard)",
    placeholder: "e.g. Rosie, owner of Rosie's Bakery",
  },
  {
    key: "action",
    label: "Project summary",
    hint: "One-line summary of what you are building",
    placeholder: "e.g. Website with custom cake pre-orders",
  },
  {
    key: "byWhen",
    label: "By when",
    hint: "Target launch date or deadline",
    placeholder: "e.g. Before the spring launch",
  },
] as const;

type Intake = Brief["intake"];

/** Server codes the intake screen understands (superset of the shared ErrorState codes). */
type IntakeErrorCode = ApiErrorCode | "AI_QUOTA" | "AI_BLOCKED" | "AI_NOT_CONFIGURED";

type ExtractPayload = {
  points?: Point[];
  error?: { code?: IntakeErrorCode; message?: string };
};

type ExtractError = {
  code: IntakeErrorCode;
  message?: string;
};

const MSG_UNREACHABLE =
  "Could not reach the server. Check your connection and try again. Your text is safe.";
const MSG_SAVE_FAILED =
  "We got the result but could not save it. Your text is safe \u2014 try again.";

const CODE_MESSAGES: Record<IntakeErrorCode, string | undefined> = {
  BAD_INPUT: undefined,
  RATE_LIMITED: "Too many requests right now. Wait a moment, then try again. Your text is safe.",
  AI_TIMEOUT: "The analysis took too long. Your text is safe \u2014 try again.",
  AI_INVALID: undefined,
  INTERNAL: undefined,
  AI_QUOTA: "The AI service is at capacity right now. Try again in a little while. Your text is safe.",
  AI_BLOCKED:
    "The AI could not process this text. Try rewording it or removing sensitive parts. Your text is safe.",
  AI_NOT_CONFIGURED: "AI analysis is not set up on this server yet. Your text is safe.",
};

const DRAFT_KEY = "briefready:intake-draft";

function saveDraft(text: string) {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, text);
  } catch {
    /* storage unavailable */
  }
}

function clearDraft() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage unavailable */
  }
}

function readDraft(): string {
  try {
    return window.sessionStorage.getItem(DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

const STAGES = ["Reading your request\u2026", "Finding the points\u2026", "Almost done\u2026"];

function ExtractStage() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => Math.min(n + 1, STAGES.length - 1)), 2500);
    return () => clearInterval(id);
  }, []);
  return (
    <p aria-live="polite" className="font-sans text-sm text-muted-foreground">
      {STAGES[i]}
    </p>
  );
}

/** Map intake-only codes onto the codes ErrorState has built-in copy for. */
function displayCode(code: IntakeErrorCode): ApiErrorCode {
  return code === "AI_QUOTA" || code === "AI_BLOCKED" || code === "AI_NOT_CONFIGURED"
    ? "INTERNAL"
    : code;
}

type IntakeMachineState =
  | { status: "idle" }
  | { status: "editing" }
  | { status: "confirming_reextract"; request: string; intake: Intake }
  | { status: "extracting"; request: string; intake: Intake }
  | { status: "error"; error: ExtractError; submission: { request: string; intake: Intake } };

export default function IntakePage() {
  const { brief, dispatch, hydrated } = useBrief();
  const { activeId, createBrief } = useBriefs();
  const { show } = useToast();
  const router = useRouter();

  const [machine, setMachine] = useState<IntakeMachineState>({ status: "idle" });
  const [editingDetails, setEditingDetails] = useState(false);
  const [detailsDraft, setDetailsDraft] = useState<Intake>(brief.intake);
  const abortRef = useRef<AbortController | null>(null);
  const demoCheckedRef = useRef(false);

  const hasRequest = brief.request.trim().length > 0;
  const isDemoBrief = hasRequest && brief.request === SAMPLE_BRIEF.request;

  // Support /intake?demo=1 from Landing CTAs without breaking SSR or unit tests.
  useEffect(() => {
    if (!hydrated || demoCheckedRef.current) return;
    demoCheckedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1" && !hasRequest) {
      if (activeId) dispatch({ type: "LOAD", brief: SAMPLE_BRIEF });
      else createBrief(SAMPLE_BRIEF);
      show("Loaded Rosie's Bakery demo brief");
    }
  }, [hydrated, hasRequest, activeId, dispatch, createBrief, show]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  if (!hydrated) {
    return (
      <section className="space-y-6 sm:space-y-8" aria-busy="true">
        <span className="sr-only" role="status">
          Loading your brief
        </span>
        <Skeleton aria-hidden="true" className="h-16 w-full max-w-md" />
        <Skeleton aria-hidden="true" className="h-56 w-full" />
        <Skeleton aria-hidden="true" className="h-32 w-full" />
      </section>
    );
  }

  const loadSample = () => {
    if (activeId) dispatch({ type: "LOAD", brief: SAMPLE_BRIEF });
    else createBrief(SAMPLE_BRIEF);
    show("Loaded Rosie's Bakery demo brief");
    router.push("/review");
  };

  const startFreshBrief = () => {
    createBrief();
    setEditingDetails(false);
    setMachine({ status: "editing" });
  };

  const runExtract = async (request: string, intake: Intake) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setMachine({ status: "extracting", request, intake });
    saveDraft(request);

    const fail = (code: IntakeErrorCode, message?: string) =>
      setMachine({
        status: "error",
        error: { code, message },
        submission: { request, intake },
      });

    let res: Response;
    let data: ExtractPayload | null;
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new TypeError("offline");
      }
      res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request, intake }),
        signal: controller.signal,
      });
      data = (await res.json().catch(() => null)) as ExtractPayload | null;
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof Error && err.name === "AbortError") return;
      fail("INTERNAL", MSG_UNREACHABLE);
      return;
    }

    if (controller.signal.aborted) return;

    if (!res.ok || !data || !Array.isArray(data.points)) {
      const code: IntakeErrorCode =
        data?.error?.code ??
        (res.status === 429
          ? "RATE_LIMITED"
          : res.status === 502 || res.status === 504
            ? "AI_TIMEOUT"
            : res.status === 422
              ? "AI_INVALID"
              : res.status === 400
                ? "BAD_INPUT"
                : "INTERNAL");
      fail(code, data?.error?.message ?? CODE_MESSAGES[code]);
      return;
    }

    try {
      const parsed = ExtractResponseSchema.safeParse(data);
      if (!parsed.success) {
        fail("AI_INVALID");
        return;
      }

      const action = {
        type: "LOAD_EXTRACTION" as const,
        base: activeId ? brief : undefined,
        request,
        intake,
        points: parsed.data.points,
      };
      if (!tryApplyAction(brief, action).ok) {
        fail("AI_INVALID", "Some points refer to missing or conflicting requirements.");
        return;
      }
      dispatch(action);
      clearDraft();
      setMachine({ status: "idle" });
      show(`Extracted ${parsed.data.points.length} points`);
      router.push("/review");
    } catch (err) {
      console.error("intake post-extract failure:", err instanceof Error ? err.name : "unknown");
      fail("INTERNAL", MSG_SAVE_FAILED);
    }
  };

  const cancelExtraction = () => {
    abortRef.current?.abort();
    if (machine.status === "extracting") {
      setMachine({
        status: "error",
        error: {
          code: "INTERNAL",
          message: "Extraction cancelled. Your request text is still here.",
        },
        submission: { request: machine.request, intake: machine.intake },
      });
    } else {
      setMachine({ status: "editing" });
    }
  };

  const handleFormSubmit = (reqText: string, intakeData: Intake) => {
    const editingExisting = hasRequest && machine.status === "editing";
    if (editingExisting && reqText === brief.request) {
      // Request text is unchanged: save intake details directly without wiping work.
      dispatch({ type: "UPDATE_INTAKE", intake: intakeData });
      setMachine({ status: "idle" });
      show("Intake details updated");
      return;
    }

    const hasExistingWork =
      editingExisting &&
      (brief.points.length > 0 ||
        brief.questions.length > 0 ||
        brief.tasks.length > 0 ||
        brief.readback.corrections.length > 0);

    if (hasExistingWork) {
      setMachine({ status: "confirming_reextract", request: reqText, intake: intakeData });
      return;
    }

    void runExtract(reqText, intakeData);
  };

  if (machine.status === "extracting") {
    return (
      <section className="space-y-6 sm:space-y-8" aria-busy="true">
        <PageHeader
          step={1}
          title="Intake"
          description="Extracting requirements and verifying quotes against the request..."
          action={
            <Button type="button" variant="outline" onClick={cancelExtraction}>
              <X aria-hidden="true" className="size-4" />
              Cancel
            </Button>
          }
        />
        <span className="sr-only" role="status">
          Extracting requirements from your request
        </span>
        <Card className="space-y-4 p-6">
          <ExtractStage />
          <Skeleton aria-hidden="true" className="h-6 w-48" />
          <Skeleton aria-hidden="true" className="h-28 w-full" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton aria-hidden="true" className="h-20 w-full" />
            <Skeleton aria-hidden="true" className="h-20 w-full" />
          </div>
        </Card>
      </section>
    );
  }

  const showForm =
    !hasRequest ||
    machine.status === "editing" ||
    machine.status === "error" ||
    machine.status === "confirming_reextract";

  if (showForm) {
    const lastSubmission =
      machine.status === "error"
        ? machine.submission
        : machine.status === "confirming_reextract"
          ? { request: machine.request, intake: machine.intake }
          : null;

    return (
      <section className="space-y-6 sm:space-y-8">
        <PageHeader
          step={1}
          title="Intake"
          description={
            hasRequest
              ? "Edit the client's request or update project details."
              : "Paste what the client sent. BriefReady pulls out requirements and checks every quote."
          }
        />

        {!hasRequest ? (
          <Card
            surface="glass"
            className="flex flex-col gap-3 border-primary/25 p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Sparkles aria-hidden="true" className="size-5" />
              </span>
              <div className="space-y-0.5">
                <p className="font-sub text-base font-semibold text-foreground">
                  New here? Try the Rosie&apos;s Bakery demo
                </p>
                <p className="font-sans text-sm text-muted-foreground">
                  Loads a realistic freelance client request at 36% clarity so you can test Review,
                  the Interview loop, and reaching the 80% target.
                </p>
              </div>
            </div>
            <GlassButton variant="glass" onClick={loadSample} className="shrink-0" data-tour="intake-sample">
              Load demo brief
            </GlassButton>
          </Card>
        ) : null}

        {machine.status === "error" ? (
          <ErrorState
            code={displayCode(machine.error.code)}
            message={machine.error.message ?? CODE_MESSAGES[machine.error.code]}
            onRetry={() => void runExtract(machine.submission.request, machine.submission.intake)}
          />
        ) : null}

        <RequestForm
          key={hasRequest ? "edit" : "new"}
          initialRequest={lastSubmission?.request ?? (brief.request || readDraft())}
          initialIntake={lastSubmission?.intake ?? brief.intake}
          editing={hasRequest}
          onSubmit={handleFormSubmit}
          onSample={loadSample}
          onCancel={() => setMachine({ status: "idle" })}
        />

        <Dialog
          open={machine.status === "confirming_reextract"}
          onOpenChange={(open) => {
            if (!open && machine.status === "confirming_reextract") {
              setMachine({ status: "editing" });
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Re-extract changed request?</DialogTitle>
              <DialogDescription>
                You edited the client request text. Re-extracting will reset existing interview
                answers, tasks, and read-back approvals, and re-verify every requirement from the
                new text.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setMachine({ status: "editing" })}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  if (machine.status === "confirming_reextract") {
                    void runExtract(machine.request, machine.intake);
                  }
                }}
              >
                Re-extract requirements
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>
    );
  }

  const saveInlineDetails = (event: FormEvent) => {
    event.preventDefault();
    dispatch({ type: "UPDATE_INTAKE", intake: detailsDraft });
    setEditingDetails(false);
    show("Intake details saved");
  };

  return (
    <section className="space-y-6 sm:space-y-8">
      <PageHeader
        step={1}
        title="Intake"
        description="The client's original request and project summary, kept in this browser."
        action={
          <>
            <GlassButton
              variant="glass"
              data-tour="intake-loaded-edit"
              onClick={() => setMachine({ status: "editing" })}
            >
              Edit request
            </GlassButton>
            <GlassButton variant="primary" href="/review" data-tour="intake-loaded-next">
              Review requirements
            </GlassButton>
          </>
        }
      />

      {isDemoBrief ? (
        <Card
          surface="glass"
          data-tour="intake-loaded-banner"
          className="flex flex-col gap-3 border-primary/25 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-0.5">
            <p className="font-sub text-sm font-semibold text-primary">
              Demo active · Rosie&apos;s Bakery
            </p>
            <p className="font-sans text-sm text-foreground/90">
              Review the extracted points, answer interview questions to reach the 80% clarity
              target, or start your own brief anytime.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={startFreshBrief}>
            Start my own brief
          </Button>
        </Card>
      ) : null}

      <Card className="gap-3 p-6" data-tour="intake-loaded-request">
        <h2 className="font-sub text-lg font-semibold text-foreground">Client request</h2>
        <p className="whitespace-pre-wrap font-sans text-base leading-[26px] text-foreground">
          {brief.request}
        </p>
      </Card>

      <Card className="gap-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-sub text-lg font-semibold text-foreground">Intake details</h2>
            <p className="font-sans text-sm text-muted-foreground">
              Shown on your dashboard cards to tell client projects apart.
            </p>
          </div>
          {!editingDetails ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setDetailsDraft(brief.intake);
                setEditingDetails(true);
              }}
            >
              <Pencil aria-hidden="true" className="size-4" />
              Edit details
            </Button>
          ) : null}
        </div>

        {editingDetails ? (
          <form onSubmit={saveInlineDetails} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              {FIELDS.map((field) => (
                <div key={field.key} className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`inline-intake-${field.key}`}
                    className="font-sub text-sm font-semibold text-foreground"
                  >
                    {field.label}
                  </label>
                  <Input
                    id={`inline-intake-${field.key}`}
                    type="text"
                    maxLength={field.key === "action" ? 500 : 300}
                    value={detailsDraft[field.key]}
                    onChange={(e) =>
                      setDetailsDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                  />
                  <span className="font-sans text-xs text-muted-foreground">{field.hint}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="secondary" size="sm">
                Save details
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEditingDetails(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background/50">
            {FIELDS.map((field) => {
              const value = brief.intake[field.key].trim();
              return (
                <div
                  key={field.key}
                  className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-4 py-3"
                >
                  <dt className="font-sub text-sm font-semibold text-foreground">{field.label}</dt>
                  <dd className="min-w-0 break-words font-sans text-base text-muted-foreground sm:text-right">
                    {value || "Not set"}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </Card>
    </section>
  );
}

function RequestForm({
  initialRequest,
  initialIntake,
  editing,
  onSubmit,
  onSample,
  onCancel,
}: {
  initialRequest: string;
  initialIntake: Intake;
  editing: boolean;
  onSubmit: (request: string, intake: Intake) => void;
  onSample: () => void;
  onCancel: () => void;
}) {
  const [request, setRequest] = useState(initialRequest);
  const [intake, setIntake] = useState<Intake>(initialIntake);
  const trimmed = request.trim().length;
  const tooShort = trimmed > 0 && trimmed < MIN_LENGTH;
  const tooLong = request.length > MAX_LENGTH;
  const canSubmit = trimmed >= MIN_LENGTH && !tooLong;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    onSubmit(request, {
      who: intake.who.trim(),
      action: intake.action.trim(),
      byWhen: intake.byWhen.trim(),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8">
      <Card
        role="note"
        data-tour="intake-privacy"
        className="flex-row items-start gap-3 border border-border bg-secondary/80 p-4 text-secondary-foreground"
      >
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
        <p className="font-sans text-sm leading-relaxed">
          <strong className="font-semibold text-foreground">Privacy notice:</strong> Remove
          personal contact info (phone numbers, emails, street addresses) before pasting. Requests
          stay in this browser and are never logged or stored on a server.
        </p>
      </Card>

      <Card className="gap-3 p-6">
        <label htmlFor="intake-request" className="font-sub text-lg font-semibold text-foreground">
          Paste the client&apos;s request
        </label>
        <Textarea
          id="intake-request"
          data-tour="intake-paste"
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          aria-describedby="intake-request-help"
          aria-invalid={tooLong}
          placeholder="Paste the email, Slack message, or DM exactly as the client wrote it."
          className="min-h-48 max-h-[60vh] overflow-y-auto leading-[26px]"
        />
        <div
          id="intake-request-help"
          className="flex flex-wrap items-center justify-between gap-2 font-sans text-sm text-muted-foreground"
        >
          <span>
            {tooLong
              ? `Request exceeds the ${MAX_LENGTH.toLocaleString()} character limit.`
              : tooShort
                ? `Add a little more detail (at least ${MIN_LENGTH} characters).`
                : "Keeping the client's original wording gives stronger quote receipts."}
          </span>
          <span
            className={`tabular-nums ${tooLong ? "font-semibold text-missing-fg" : ""}`}
          >
            {request.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()} characters
          </span>
        </div>
      </Card>

      <Card className="gap-4 p-6">
        <div>
          <h2 className="font-sub text-lg font-semibold text-foreground">
            Project summary <span className="font-sans text-sm font-normal text-muted-foreground">(optional)</span>
          </h2>
          <p className="font-sans text-sm text-muted-foreground">
            Helps organize multiple client briefs on your dashboard.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {FIELDS.map((field) => (
            <div key={field.key} className="flex flex-col gap-1.5">
              <label
                htmlFor={`intake-${field.key}`}
                className="font-sub text-sm font-semibold text-foreground"
              >
                {field.label}
              </label>
              <Input
                id={`intake-${field.key}`}
                type="text"
                value={intake[field.key]}
                onChange={(e) => setIntake((prev) => ({ ...prev, [field.key]: e.target.value }))}
                placeholder={field.placeholder}
              />
              <span className="font-sans text-xs text-muted-foreground">{field.hint}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <GlassButton type="submit" variant="primary" disabled={!canSubmit} data-tour="intake-extract">
          {editing ? "Re-extract & review" : "Review request"}
        </GlassButton>
        {editing ? (
          <GlassButton variant="glass" onClick={onCancel}>
            Cancel
          </GlassButton>
        ) : (
          <GlassButton variant="glass" onClick={onSample} data-tour="intake-sample">
            Use the sample request
          </GlassButton>
        )}
      </div>
    </form>
  );
}
