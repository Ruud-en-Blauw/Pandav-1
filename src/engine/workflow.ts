import { shouldStopInterview } from "./clarity";
import { exportView } from "./exports/document";
import type { Brief } from "./types";

export type PrimaryWorkflowStage = "intake" | "review" | "interview" | "handoff";
export type WorkflowStage = PrimaryWorkflowStage | "readback" | "team";

export type InterviewLoopState =
  | "idle"
  | "asking"
  | "follow_up"
  | "complete"
  | "stopped";

export type AiRequestState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success" }
  | { status: "error"; error: string };

export interface WorkflowNextStep {
  stage: PrimaryWorkflowStage;
  label: string;
  href: string;
  description: string;
}

export interface WorkflowState {
  currentStage: PrimaryWorkflowStage;
  completed: Record<string, boolean>;
  nextStep: WorkflowNextStep;
  canHandoff: boolean;
  ready: boolean;
  approved: boolean;
  invalid: boolean;
  optionalStages: {
    readback: { href: string; approved: boolean };
    team: { href: string; count: number };
  };
}

/** Derive the unified workflow state from a brief snapshot. */
export function deriveWorkflowState(brief: Brief): WorkflowState {
  const view = exportView(brief);
  const hasIntake = brief.request.trim().length > 0 && brief.points.length > 0;
  const hasReviewed =
    hasIntake &&
    brief.points.some(
      (p) =>
        p.status === "confirmed" ||
        p.status === "on_hold" ||
        p.owner === "client",
    );
  const interviewDone =
    hasIntake &&
    (shouldStopInterview(brief) || view.ready || view.approved);
  const handoffDone = view.approved || view.ready;

  const currentStage: PrimaryWorkflowStage = !hasIntake
    ? "intake"
    : !hasReviewed
      ? "review"
      : !interviewDone
        ? "interview"
        : "handoff";

  const nextStep: WorkflowNextStep =
    currentStage === "intake"
      ? {
          stage: "intake",
          label: "Start intake",
          href: "/intake",
          description:
            "Paste or describe the project request to extract scope points.",
        }
      : currentStage === "review"
        ? {
            stage: "review",
            label: "Review points",
            href: "/review",
            description:
              "Confirm extracted points and flag any missing or unclear items.",
          }
        : currentStage === "interview"
          ? {
              stage: "interview",
              label: "Continue interview",
              href: "/interview",
              description:
                "Answer targeted questions to resolve open scope points.",
            }
          : {
              stage: "handoff",
              label: "Prepare hand-off",
              href: "/interview#handoff",
              description:
                "Export the verified brief, context pack, or plan prompt.",
            };

  return {
    currentStage,
    completed: {
      "/intake": hasIntake,
      "/review": hasReviewed,
      "/interview": interviewDone,
      "/interview#handoff": handoffDone,
      "/readback": view.approved,
      "/team": brief.team.length > 0,
    },
    nextStep,
    canHandoff: handoffDone,
    ready: view.ready,
    approved: view.approved,
    invalid: view.invalid,
    optionalStages: {
      readback: { href: "/readback", approved: view.approved },
      team: { href: "/team", count: brief.team.length },
    },
  };
}
