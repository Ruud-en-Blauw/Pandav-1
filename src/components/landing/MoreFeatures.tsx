import { Reveal } from "@/components/ui/Reveal";

const FEATURES = [
  {
    title: "Buddy chat",
    body: "Ask the Advisor Buddy a question about your brief and get a short, specific answer.",
  },
  {
    title: "Token estimator",
    body: "Preview how many tokens your PLAN_PROMPT.md uses across GPT, Claude and DeepSeek. Estimates are illustrative.",
  },
  {
    title: "Team capacity",
    body: "Check each owner's weekly hours against the tasks you assign. Overflow stays visible.",
  },
];

export function MoreFeatures() {
  return (
    <section aria-labelledby="more-title" className="bg-background px-4 py-12 sm:px-6 md:py-16 lg:px-8">
      <Reveal className="mx-auto max-w-[1200px]">
        <h2 id="more-title" className="font-display text-[28px] leading-[34px] font-semibold text-foreground">
          Built into every brief
        </h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3 md:gap-6">
          {FEATURES.map((feature, index) => (
            <Reveal
              key={feature.title}
              as="li"
              delay={index * 80}
              className="rounded-lg border border-border bg-card p-4 sm:p-6"
            >
              <h3 className="font-sans text-xl leading-7 font-semibold text-card-foreground">{feature.title}</h3>
              <p className="mt-2 font-sans text-base leading-[26px] text-card-foreground">{feature.body}</p>
            </Reveal>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}

export default MoreFeatures;
