import { Reveal } from "@/components/ui/Reveal";
import { StatusBadge, type EvidenceStatus } from "./StatusBadge";

type Output = {
  title: string;
  body: string;
  rows?: { label: string; status: EvidenceStatus }[];
  files?: string[];
};

const OUTPUTS: Output[] = [
  {
    title: "Project brief",
    body: "Every requirement with its status and quote from your client.",
    rows: [
      { label: "Opening hours", status: "Confirmed" },
      { label: "Delivery area", status: "Unclear" },
      { label: "Menu sizes", status: "Missing" },
    ],
  },
  {
    title: "Client questions",
    body: "Only the questions you still need answered before quoting.",
    rows: [
      { label: "Delivery date", status: "Unclear" },
      { label: "Budget range", status: "Missing" },
      { label: "Brand colours", status: "Confirmed" },
    ],
  },
  {
    title: "Team plan",
    body: "Confirmed work split by owner. Also lists what to confirm before you start building.",
    rows: [
      { label: "Logo files", status: "Missing" },
      { label: "Sign-off contact", status: "Confirmed" },
      { label: "Revision limit", status: "Unclear" },
    ],
  },
  {
    title: "AI hand-off files",
    body: "Plain files you can paste into your AI coding tool, each matching the reviewed brief.",
    files: ["BRIEF.md", "CONTEXT.md", "PLAN_PROMPT.md"],
  },
];

export function Outputs() {
  return (
    <section aria-labelledby="outputs-title" className="bg-background px-4 py-12 sm:px-6 md:py-16 lg:px-8">
      <Reveal className="mx-auto max-w-[1200px]">
        <p className="font-sub text-xs font-semibold uppercase tracking-[0.04em] text-primary">
          What you walk away with
        </p>
        <h2 id="outputs-title" className="mt-2 font-display text-[1.75rem] leading-[2.125rem] font-semibold text-foreground">
          What you get
        </h2>
        <ul data-tour="landing-outputs" className="mt-8 grid gap-4 md:grid-cols-2 md:gap-6">
          {OUTPUTS.map((output) => (
            <li key={output.title} className="rounded-lg border border-border bg-card p-4 sm:p-6">
              <h3 className="font-sans text-xl leading-7 font-semibold text-card-foreground">{output.title}</h3>
              <p className="mt-2 font-sans text-base leading-[26px] text-card-foreground">{output.body}</p>
              {output.rows ? (
                <ul className="mt-4 flex flex-col gap-3">
                  {output.rows.map((row) => (
                    <li
                      key={row.label}
                      className="flex flex-wrap items-center justify-between gap-3 font-sans text-sm leading-5 text-card-foreground"
                    >
                      <span className="min-w-0">{row.label}</span>
                      <StatusBadge status={row.status} />
                    </li>
                  ))}
                </ul>
              ) : null}
              {output.files ? (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {output.files.map((file) => (
                    <li
                      key={file}
                      className="rounded-sm border border-border bg-elevated px-2 py-1 font-mono text-sm leading-[22px] text-card-foreground"
                    >
                      {file}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}

export default Outputs;
