"use client";

import { useState } from "react";
import { deriveWorkflowState } from "@/engine";
import { useBrief } from "@/engine/store/BriefProvider";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyBriefState } from "../_components/EmptyBriefState";
import { PageHeader } from "../_components/PageHeader";
import { GlassButton } from "@/components/glass/GlassButton";
import { RequestHighlights } from "@/components/feedback/RequestHighlights";
import { BriefEditor } from "./BriefEditor";
import { HandoffPanel } from "./HandoffPanel";
import { InterviewThread } from "./InterviewThread";

export default function InterviewPage() {
  const { brief, hydrated } = useBrief();
  const [activePointId, setActivePointId] = useState<string | null>(null);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-7xl">
        <span className="sr-only" role="status">
          Loading your brief
        </span>
        <Skeleton className="mb-6 h-10 w-40" />
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)_360px]">
          <Skeleton aria-hidden="true" className="h-64 w-full" />
          <Skeleton aria-hidden="true" className="h-96 w-full" />
          <Skeleton aria-hidden="true" className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (brief.request.trim().length === 0) return <EmptyBriefState />;

  const workflow = deriveWorkflowState(brief);

  return (
    <div className="mx-auto max-w-7xl space-y-6 sm:space-y-8">
      <a
        href="#interview-answer"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-md focus:ring-2 focus:ring-ring"
      >
        Skip to current question
      </a>
      <PageHeader
        step={3}
        title="Interview"
        description="Answer one question at a time. Your brief updates as you go."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <GlassButton variant="glass" href={workflow.nextStep.href}>
              {workflow.nextStep.label}
            </GlassButton>
            <GlassButton variant="glass" href={workflow.optionalStages.readback.href}>
              Read-back
            </GlassButton>
            <GlassButton variant="glass" href={workflow.optionalStages.team.href}>
              Team
            </GlassButton>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)_360px]">
        <section
          data-tour="interview-request"
          aria-labelledby="request-pane-heading"
          className="order-2 flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:order-none lg:self-start"
        >
          <h2
            id="request-pane-heading"
            className="font-display text-lg font-semibold text-foreground"
          >
            Request
          </h2>
          <Card className="stroke-card p-4">
            <RequestHighlights
              request={brief.request}
              points={brief.points}
              focusPointId={activePointId}
              onSelect={setActivePointId}
            />
          </Card>
        </section>

        <div data-tour="interview-thread" className="order-1 min-w-0 lg:order-none">
          <InterviewThread onActivePointChange={setActivePointId} />
        </div>

        <div data-tour="interview-editor" className="order-3 min-w-0 lg:order-none">
          <BriefEditor activePointId={activePointId} />
        </div>
      </div>

      <HandoffPanel />
    </div>
  );
}
