export type TourPageId = "landing" | "intake" | "review" | "interview" | "team" | "dashboard";

export type TourStep = {
  /** Matches the `data-tour` attribute on the target element. */
  id: string;
  title: string;
  /** What this does. */
  what: string;
  /** Where it lives on the site. */
  where: string;
};

export const TOUR_PAGE_ORDER: readonly TourPageId[] = [
  "landing",
  "intake",
  "review",
  "interview",
  "team",
  "dashboard",
];

export const TOUR_PAGE_PATHS: Record<TourPageId, string> = {
  landing: "/",
  intake: "/intake",
  review: "/review",
  interview: "/interview",
  team: "/team",
  dashboard: "/dashboard",
};

/** Where "Next page" goes from the last step of each page. */
export const TOUR_NEXT_HREF: Record<TourPageId, string | null> = {
  landing: "/intake?demo=1&tour=1",
  intake: "/review?demo=1&tour=1",
  review: "/interview?demo=1&tour=1",
  interview: "/team?demo=1&tour=1",
  team: "/dashboard?demo=1&tour=1",
  dashboard: null,
};

export const TOUR_NEXT_LABEL: Record<TourPageId, string | null> = {
  landing: "Next page: Intake",
  intake: "Next page: Review",
  review: "Next page: Interview",
  interview: "Next page: Team",
  team: "Next page: Your briefs",
  dashboard: null,
};

export const TOUR_PAGE_TITLES: Record<TourPageId, string> = {
  landing: "Home",
  intake: "Intake",
  review: "Review",
  interview: "Interview",
  team: "Team",
  dashboard: "Your briefs",
};

export const TOUR_STEPS: Record<TourPageId, readonly TourStep[]> = {
  landing: [
    {
      id: "landing-start",
      title: "Start here",
      what: "Create a brief from your own request, or try a ready-made sample. Nothing to sign up for.",
      where: "Top of the home page, under the headline.",
    },
    {
      id: "landing-how",
      title: "How it works",
      what: "Three steps: paste the request, answer a few questions, then hand off a clear brief.",
      where: "The \"How it works\" section, just below the top of the home page.",
    },
    {
      id: "landing-outputs",
      title: "What you get",
      what: "A quote-backed brief, questions for the client, a team plan and files for your AI coding tool.",
      where: "The \"What you get\" section further down the home page.",
    },
  ],
  intake: [
    {
      id: "intake-paste",
      title: "Paste the request",
      what: "Drop in the client's email, chat or notes exactly as they sent it. Messy is fine.",
      where: "The big text box at the top of the Intake page.",
    },
    {
      id: "intake-sample",
      title: "Use a sample brief",
      what: "No request handy? Load a made-up one to see how everything works.",
      where: "Next to the text box on the Intake page.",
    },
    {
      id: "intake-extract",
      title: "Extract the points",
      what: "Splits the request into separate requirements, each tied to the words that support it.",
      where: "The main button under the text box on the Intake page.",
    },
    {
      id: "intake-privacy",
      title: "Your text stays here",
      what: "Your request is kept in this browser. Nothing is saved to an account.",
      where: "The privacy note near the Extract button on the Intake page.",
    },
  ],
  review: [
    {
      id: "review-clarity",
      title: "Clarity score",
      what: "Shows how ready the brief is. Reach 80% with every must-have confirmed to unlock hand-off.",
      where: "The bar at the top of the Review page.",
    },
    {
      id: "review-request",
      title: "The original request",
      what: "The client's words with highlights. Click a highlight to jump to the point it supports.",
      where: "The left column of the Review page.",
    },
    {
      id: "review-filter",
      title: "Filter by status",
      what: "Show only confirmed, unclear or missing points, so you can focus on what needs work.",
      where: "The row of filter buttons above the list of points.",
    },
    {
      id: "review-points",
      title: "Points and evidence",
      what: "Each requirement with its quote. Confirm it, edit it, or set it to Lock or Flex.",
      where: "The right column of the Review page.",
    },
  ],
  interview: [
    {
      id: "interview-request",
      title: "Request for reference",
      what: "The client's original words stay in view while you answer, so nothing gets lost.",
      where: "The left column of the Interview page.",
    },
    {
      id: "interview-thread",
      title: "One question at a time",
      what: "Answer, or skip a tricky one and return later. Every answer raises clarity.",
      where: "The middle column of the Interview page.",
    },
    {
      id: "interview-editor",
      title: "Your brief, live",
      what: "The brief updates as you answer. You can also edit a point directly here.",
      where: "The right column of the Interview page. Hand-off is at the bottom.",
    },
  ],
  team: [
    {
      id: "team-add",
      title: "Add people",
      what: "Add yourself or a collaborator with skills and weekly hours. Solo is fine.",
      where: "The \"Add yourself or a collaborator\" card on the Team page.",
    },
    {
      id: "team-split",
      title: "Split the work",
      what: "Sorts the confirmed requirements into build lanes based on skills and hours.",
      where: "The \"Split work\" button at the top right of the Team page.",
    },
    {
      id: "team-workload",
      title: "Weekly workload",
      what: "Estimate hours per task and see who carries what. Drag a task to reassign it.",
      where: "The lanes below the team cards, once the work is split.",
    },
  ],
  dashboard: [
    {
      id: "dashboard-list",
      title: "Your saved briefs",
      what: "Every brief you have made on this device. Open, rename, duplicate or delete them.",
      where: "The Your briefs page, reached from the menu.",
    },
    {
      id: "dashboard-privacy",
      title: "Stored in this browser",
      what: "Briefs live in your browser, not on a server. Clearing site data removes them.",
      where: "The Your briefs page.",
    },
    {
      id: "dashboard-new",
      title: "Start another",
      what: "Begin a new brief any time. Your earlier ones stay put.",
      where: "The Your briefs page, near the top.",
    },
  ],
};

export const INTAKE_LOADED_STEPS: readonly TourStep[] = [
  {
    id: "intake-loaded-banner",
    title: "You're in the demo",
    what: "A sample client (Rosie's Bakery) is loaded so you can see the whole flow. \"Start my own brief\" switches to your own request.",
    where: "The Demo active banner at the top of the Intake page.",
  },
  {
    id: "intake-loaded-request",
    title: "The client's own words",
    what: "BriefReady keeps the original message exactly as sent, so every point it finds can be traced back to a quote.",
    where: "The Client request card on the Intake page.",
  },
  {
    id: "intake-loaded-edit",
    title: "Change the request",
    what: "Edit or replace the message any time; points are re-extracted.",
    where: "The Edit request button, top right.",
  },
  {
    id: "intake-loaded-next",
    title: "Review what was found",
    what: "Next you check the extracted points, see clarity, and decide what to ask the client.",
    where: "The Review requirements button, top right.",
  },
];

export function pageIdForPath(pathname: string): TourPageId | null {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  for (const id of TOUR_PAGE_ORDER) {
    if (TOUR_PAGE_PATHS[id] === clean) return id;
  }
  return null;
}

const ALL_STEPS: ReadonlyMap<string, TourStep> = new Map([
  ...TOUR_PAGE_ORDER.flatMap((p) => TOUR_STEPS[p].map((s) => [s.id, s] as const)),
  ...INTAKE_LOADED_STEPS.map((s) => [s.id, s] as const),
]);

export function stepById(id: string): TourStep | undefined {
  return ALL_STEPS.get(id);
}
