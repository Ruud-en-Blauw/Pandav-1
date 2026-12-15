"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Download } from "lucide-react";
import {
  briefToJson,
  briefToMarkdown,
  clientQuestionsToText,
  contextToMarkdown,
  deriveWorkflowState,
  planToMarkdown,
  preparePlanPrompt,
  scheduleTeamPlan,
} from "@/engine";
import { useBrief } from "@/engine/store/BriefProvider";
import { GlassButton } from "@/components/glass/GlassButton";
import { Card } from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { UnderConstruction } from "@/components/wip/UnderConstruction";
import { useToast } from "@/components/ui/Toast";
import { exportView } from "@/engine/exports/document";

// Only rendered inside the expanded Plan prompt tab.
const TokenEstimator = dynamic(
  () => import("./TokenEstimator").then((m) => m.TokenEstimator),
  { loading: () => <span className="inline-block h-11 w-36" aria-hidden="true" /> }
);

type ExportSpec = {
  id: string;
  label: string;
  filename: string;
  mimeType: string;
  content: string;
  blocked?: boolean;
  blockedReason?: string;
};

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function HandoffPanel() {
  const { brief } = useBrief();
  const { show } = useToast();
  const [activeTab, setActiveTab] = useState("brief-md");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [scopeCheckOpen, setScopeCheckOpen] = useState(false);
  const [scopeCheckMessage, setScopeCheckMessage] = useState<string | null>(null);

  const { workflow, prompt, exportsList } = useMemo(() => {
  const workflow = deriveWorkflowState(brief);
  const prompt = preparePlanPrompt(brief);
  const view = exportView(brief);
  const planPromptReason = view.approved
    ? "Set Lock or Flex on at least one confirmed point in Review, then approve the brief again in Read-back. Editing a brief after approval un-approves it."
    : "Approve the current brief in Read-back first. Editing the brief after approval removes the approval, and every point you want in the plan needs Lock or Flex.";
  const schedule = scheduleTeamPlan(brief);
  const noTasks = brief.tasks.length === 0;
  const planBlocked = noTasks ||
    schedule.errors.some(e => e.code === "CYCLE_DETECTED" || e.code === "IMPOSSIBLE_SCHEDULE");
  const exportsList: ExportSpec[] = [
    {
      id: "brief-md",
      label: "Brief",
      filename: "BRIEF.md",
      mimeType: "text/markdown;charset=utf-8",
      content: briefToMarkdown(brief),
    },
    {
      id: "context-md",
      label: "Context",
      filename: "CONTEXT.md",
      mimeType: "text/markdown;charset=utf-8",
      content: contextToMarkdown(brief),
    },
    {
      id: "plan-prompt-md",
      label: "Plan prompt",
      filename: "PLAN_PROMPT.md",
      mimeType: "text/markdown;charset=utf-8",
      content: prompt.content,
      blocked: !prompt.allowed,
      blockedReason: prompt.allowed ? undefined : planPromptReason,
    },
    {
      id: "client-questions-txt",
      label: "Client questions",
      filename: "CLIENT_QUESTIONS.txt",
      mimeType: "text/plain;charset=utf-8",
      content: clientQuestionsToText(brief),
    },
    {
      id: "plan-md",
      label: "Plan",
      filename: "PLAN.md",
      mimeType: "text/markdown;charset=utf-8",
      content: planToMarkdown(brief),
      blocked: planBlocked,
      blockedReason: noTasks
        ? "No tasks yet. Split work on the Team page to build a schedule."
        : "Fix the dependency cycle or impossible schedule on the Team page to unlock PLAN.md.",
    },
    {
      id: "brief-json",
      label: "JSON",
      filename: "brief.json",
      mimeType: "application/json;charset=utf-8",
      content: briefToJson(brief),
    },
  ];
  return { workflow, prompt, exportsList };
  }, [brief]);

  const handleCopy = async (item: ExportSpec) => {
    try {
      await navigator.clipboard.writeText(item.content);
      show(`${item.filename} copied`);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 2000);
    } catch {
      show("Copy failed — select the text manually");
    }
  };

  const handleDownload = (item: ExportSpec) => {
    triggerDownload(item.filename, item.content, item.mimeType);
    show(`Downloaded ${item.filename}`);
  };

  const handleDownloadAll = () => {
    const shareable = exportsList.filter(item => !item.blocked && item.id !== "brief-json" && item.id !== "plan-md");
    for (const item of shareable) {
      triggerDownload(item.filename, item.content, item.mimeType);
    }
    show(`Started ${shareable.length} downloads`);
  };

  const handleToggleScopeCheck = async () => {
    const nextOpen = !scopeCheckOpen;
    setScopeCheckOpen(nextOpen);
    if (!nextOpen || scopeCheckMessage !== null) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("/api/scope-check", {
        method: "POST",
        signal: controller.signal,
      });
      const data = (await res.json()) as { message?: unknown };
      if (typeof data?.message === "string" && data.message.trim().length > 0) {
        setScopeCheckMessage(data.message);
      }
    } catch {
      // Static UnderConstruction card stays visible without extra message
    } finally {
      window.clearTimeout(timer);
    }
  };

  return (
    <section id="handoff" aria-labelledby="handoff-heading" className="mt-8">
      <Card className="stroke-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="handoff-heading"
            className="font-sub text-2xl leading-8 font-bold text-foreground"
          >
            Hand-off
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <GlassButton
              variant="glass"
              onClick={() => void handleToggleScopeCheck()}
              aria-expanded={scopeCheckOpen}
            >
              Scope Creep Check
            </GlassButton>
            <GlassButton
              variant={workflow.nextStep.href === "/interview#handoff" ? "primary" : "glass"}
              onClick={handleDownloadAll}
            >
              Download shareable files
            </GlassButton>
          </div>
        </div>

        {scopeCheckOpen && (
          <div className="mb-4 space-y-2">
            <UnderConstruction feature="scope-check" />
            {scopeCheckMessage && (
              <p className="text-xs text-muted-foreground">{scopeCheckMessage}</p>
            )}
          </div>
        )}

        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(String(value))}>
          <TabsList className="h-auto flex-wrap justify-start group-data-horizontal/tabs:h-auto">
            {exportsList.map((item) => (
              <TabsTrigger key={item.id} value={item.id} className="h-11 flex-none">
                <span>{item.label}</span>
                <span className="text-xs text-muted-foreground">{item.filename}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          {exportsList.map((item) => {
            const isJson = item.id === "brief-json";
            const isPlanPrompt = item.id === "plan-prompt-md";
            const copied = copiedId === item.id;
            return (
              <TabsContent key={item.id} value={item.id} className="pt-4">
                {isJson && (
                  <p className="mb-2 font-sans text-sm text-muted-foreground">
                    Private backup with the original request and answers. Keep this file separate.
                  </p>
                )}
                {item.blocked ? (
                  <p className="mb-3 rounded-xl border border-unclear-fg/35 bg-unclear-bg px-3.5 py-2 font-sans text-sm font-medium text-unclear-fg">
                    {item.blockedReason ?? "Copy and download unlock after you review and approve this brief in Read-back."}
                    {item.id === "plan-md" ? (
                      <>
                        {" "}
                        <Link href="/team" className="underline underline-offset-2">Open Team planner</Link>
                      </>
                    ) : null}
                  </p>
                ) : null}
                <div className="relative">
                  <div className={isPlanPrompt
                    ? "mb-2 flex flex-wrap justify-end gap-2"
                    : "absolute top-2 right-2 z-10 flex gap-2"}>
                    <GlassButton
                      variant="glass"
                      disabled={item.blocked}
                      onClick={() => void handleCopy(item)}
                    >
                      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                      {copied ? "Copied" : "Copy"}
                    </GlassButton>
                    {isPlanPrompt && (
                      <TokenEstimator brief={brief} activePrompt={prompt}
                        onDownloadCompact={(filename, content) => handleDownload({
                          id: "compact-handoff", label: "Compact hand-off", filename,
                          mimeType: "text/markdown;charset=utf-8", content,
                        })} />
                    )}
                    <GlassButton
                      variant="square"
                      disabled={item.blocked}
                      aria-label={`Download ${item.filename}`}
                      onClick={() => handleDownload(item)}
                    >
                      <Download aria-hidden="true" />
                    </GlassButton>
                  </div>
                  <pre
                    tabIndex={0}
                    role="region"
                    aria-label={`${item.filename} preview`}
                    className={`max-h-96 overflow-auto rounded-xl border border-border bg-background/80 p-4 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${isPlanPrompt ? "" : "pt-16"} ${
                      isJson
                        ? "font-mono text-sm leading-6"
                        : "font-sans text-sm leading-6 whitespace-pre-wrap"
                    }`}
                  >
                    {item.content}
                  </pre>
                </div>
              </TabsContent>
            );
          })}
        </Tabs>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/60 px-4 py-3">
        <div className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Next: {workflow.nextStep.label}</span>
          {" — "}
          {workflow.nextStep.description}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GlassButton variant="glass" href={workflow.optionalStages.readback.href}>
            Read-back
          </GlassButton>
          <GlassButton variant="glass" href={workflow.optionalStages.team.href}>
            Team
          </GlassButton>
        </div>
      </div>
    </section>
  );
}
