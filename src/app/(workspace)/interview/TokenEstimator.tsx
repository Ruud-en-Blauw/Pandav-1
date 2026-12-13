"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Asterisk, AudioWaveform, Bot, Calculator, ChevronDown, Sparkles } from "lucide-react";
import bakeryEstimate from "../../../../fixtures/tokenEstimator/bakery.json";
import { preparePlanPrompt } from "@/engine";
import { SAMPLE_BRIEF } from "@/engine/store/BriefProvider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
} from "@/components/ui/select";

type Model = keyof typeof bakeryEstimate.inputTokens;
type Preset = keyof typeof bakeryEstimate.outputBudgets;

const models = {
  gpt: { provider: "OpenAI", name: "GPT", Icon: Bot },
  claude: { provider: "Anthropic", name: "Claude", Icon: Asterisk },
  deepseek: { provider: "DeepSeek", name: "DeepSeek", Icon: AudioWaveform },
  gemini: { provider: "Google", name: "Gemini", Icon: Sparkles },
} satisfies Record<Model, { provider: string; name: string; Icon: typeof Asterisk }>;
const modelIds = Object.keys(models) as Model[];
const presets = ["Short", "Standard", "Detailed"] as const;
const maxModels = 3;
const format = new Intl.NumberFormat("en-US");

// The reviewed demo snapshot keeps unresolved points open and uses the normal exporter.
const samplePrompt = preparePlanPrompt({
  ...SAMPLE_BRIEF,
  points: SAMPLE_BRIEF.points.map((point) => {
    if (point.id === "P1" || point.id === "P4") return { ...point, mode: "lock" };
    if (point.id === "P2") return { ...point, mode: "flex" };
    return point;
  }),
  readback: { status: "approved", corrections: [] },
});

export function TokenEstimator({
  activePrompt,
  isBakeryDraft,
  onDownloadSample,
}: {
  activePrompt: ReturnType<typeof preparePlanPrompt>;
  isBakeryDraft: boolean;
  onDownloadSample: (content: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showSample, setShowSample] = useState(false);
  const [selected, setSelected] = useState<Model[]>(["gpt"]);
  const [preset, setPreset] = useState<Preset>("Standard");
  const modelsTrigger = useRef<HTMLButtonElement>(null);
  const selectHintId = useId();
  const presetGroup = useId();
  const ready = samplePrompt.allowed && (showSample || isBakeryDraft ||
    (activePrompt.allowed && activePrompt.content === samplePrompt.content));
  const output = bakeryEstimate.outputBudgets[preset];

  useEffect(() => {
    if (showSample) modelsTrigger.current?.focus();
  }, [showSample]);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      setOpen(nextOpen);
      if (!nextOpen) setShowSample(false);
    }}>
      <DialogTrigger render={<Button variant="outline" className="min-h-11" />}>
        <Calculator aria-hidden="true" />
        Estimate tokens
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto bg-popover sm:max-w-2xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="font-sub text-2xl font-semibold">Token estimator</DialogTitle>
          <DialogDescription>Compare token budgets for one handoff prompt and one response.</DialogDescription>
        </DialogHeader>

        {ready ? (
          <>
            <details className="rounded-xl border border-border bg-background/60 px-4 py-2">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span>{bakeryEstimate.title} · PLAN_PROMPT.md</span>
                <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </summary>
              <pre tabIndex={0} aria-label="Bakery sample plan prompt" className="my-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-border p-3 font-mono text-xs leading-relaxed">
                {samplePrompt.content}
              </pre>
              <Button variant="outline" className="mb-2 min-h-11" onClick={() => onDownloadSample(samplePrompt.content)}>
                Download sample plan prompt
              </Button>
            </details>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="font-medium">Models</p>
                <Select multiple value={selected} onValueChange={(value) => {
                  if (value.length <= maxModels) setSelected(value);
                }}>
                  <SelectTrigger ref={modelsTrigger} aria-label="Models" aria-describedby={selectHintId} className="min-h-11 w-full justify-between rounded-xl">
                    <span className="truncate">{selected.map((id) => models[id].name).join(", ") || "Select models"}</span>
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false} className="bg-popover">
                    {modelIds.map((id) => {
                      const { provider, name, Icon } = models[id];
                      return (
                        <SelectGroup key={id}>
                          <SelectLabel className="py-1">{provider}</SelectLabel>
                          <SelectItem value={id} label={name} className="min-h-11" disabled={selected.length === maxModels && !selected.includes(id)}>
                            <Icon aria-hidden="true" />
                            {name}
                          </SelectItem>
                        </SelectGroup>
                      );
                    })}
                  </SelectContent>
                </Select>
                <p id={selectHintId} className="text-xs text-muted-foreground">
                  {selected.length === maxModels ? "Remove a model to add another." : "Select up to three models."}
                </p>
              </div>

              <fieldset className="min-w-0 space-y-2">
                <legend className="mb-2 font-medium">Response budget</legend>
                <div className="grid grid-cols-3 rounded-xl border border-border bg-background/60 p-0.5">
                  {presets.map((option) => (
                    <label key={option} className="cursor-pointer">
                      <input type="radio" name={presetGroup} value={option} checked={preset === option}
                        onChange={() => setPreset(option)} className="peer sr-only" />
                      <span className="flex min-h-11 flex-col items-center justify-center rounded-lg px-1 text-xs peer-checked:bg-primary peer-checked:font-semibold peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                        {option}
                        <span className="tabular-nums">{format.format(bakeryEstimate.outputBudgets[option])}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">Each selected model uses the same output budget.</p>
              </fieldset>
            </div>

            <div aria-live="polite" className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">Preview · Illustrative estimates</p>
              {selected.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-border bg-background/60">
                  <table className="w-full text-left text-xs tabular-nums sm:text-sm">
                    <caption className="sr-only">Token budget by model</caption>
                    <thead className="border-b border-border">
                      <tr>
                        <th className="px-2 py-2 sm:px-4" scope="col">Tokens</th>
                        {selected.map((id) => (
                          <th className="px-2 py-2 text-right sm:px-4" key={id} scope="col">{models[id].name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th className="px-2 py-2 font-normal sm:px-4" scope="row">Estimated input tokens</th>
                        {selected.map((id) => <td className="px-2 py-2 text-right sm:px-4" key={id}>{format.format(bakeryEstimate.inputTokens[id])}</td>)}
                      </tr>
                      <tr>
                        <th className="px-2 py-2 font-normal sm:px-4" scope="row">Output token budget</th>
                        {selected.map((id) => <td className="px-2 py-2 text-right sm:px-4" key={id}>{format.format(output)}</td>)}
                      </tr>
                      <tr className="border-t border-border font-semibold">
                        <th className="px-2 py-2 sm:px-4" scope="row">Estimated total</th>
                        {selected.map((id) => <td className="px-2 py-2 text-right sm:px-4" key={id}>{format.format(bakeryEstimate.inputTokens[id] + output)}</td>)}
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : <p className="text-sm text-muted-foreground">Select a model to see its token budget.</p>}
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <p>Estimates for your own handoff are planned for the next round. Try the preview with the reviewed bakery handoff.</p>
            <Button className="min-h-11" onClick={() => setShowSample(true)}>Try with sample brief</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
