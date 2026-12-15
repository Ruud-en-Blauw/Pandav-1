"use client";

import { useId, useMemo, useState } from "react";
import { AlertTriangle, Asterisk, AudioWaveform, Bot, Calculator, Download, Sparkles } from "lucide-react";
import {
  buildCompactHandoff,
  estimateHandoff,
  OUTPUT_BUDGETS,
  TOKEN_MODEL_IDS,
  TOKEN_PRICING,
  type Brief,
  type OutputPreset,
  type preparePlanPrompt,
  type TokenModel,
} from "@/engine";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const icons = { gpt: Bot, claude: Asterisk, deepseek: AudioWaveform, gemini: Sparkles } satisfies Record<TokenModel, typeof Asterisk>;
const presets = Object.keys(OUTPUT_BUDGETS) as OutputPreset[];
const maxModels = 3;
const format = new Intl.NumberFormat("en-US");
const usd = (value: number) => "$" + (value < 0.01 ? value.toFixed(4) : value.toFixed(3));

export function TokenEstimator({
  brief,
  activePrompt,
  onDownloadCompact,
}: {
  brief: Brief;
  activePrompt: ReturnType<typeof preparePlanPrompt>;
  onDownloadCompact: (filename: string, content: string) => void;
}) {
  const [selected, setSelected] = useState<TokenModel[]>(["gpt"]);
  const [preset, setPreset] = useState<OutputPreset>("Standard");
  const selectHintId = useId();
  const presetGroup = useId();
  const outputBudget = OUTPUT_BUDGETS[preset];
  const includePlanPrompt = activePrompt.allowed;
  const estimate = useMemo(
    () => estimateHandoff(brief, { includePlanPrompt, outputBudget }),
    [brief, includePlanPrompt, outputBudget],
  );
  const compact = useMemo(() => buildCompactHandoff(brief, { includePlanPrompt }), [brief, includePlanPrompt]);
  const warnings = selected.filter((id) => estimate.models[id].warning !== "ok");

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" className="min-h-11" />}>
        <Calculator aria-hidden="true" />
        Estimate tokens
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto bg-popover sm:max-w-2xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="font-sub text-2xl font-semibold">Token estimator</DialogTitle>
          <DialogDescription>
            Estimated from your own hand-off files, computed in this browser. Nothing is sent anywhere.
          </DialogDescription>
        </DialogHeader>

        <p className="text-xs text-muted-foreground">
          Estimated · approximate counts within about {Math.round(TOKEN_PRICING.tolerance * 100)}% of reference counts, not an exact vendor
          tokenizer · prices and limits last checked {TOKEN_PRICING.lastChecked} (table {TOKEN_PRICING.version}).
        </p>
        <p className="text-sm">
          Counting {estimate.files.map((f) => f.name).join(", ")}.
          {estimate.planPromptExcluded && (
            <span className="mt-1 block rounded-lg border border-unclear-fg/35 bg-unclear-bg px-3 py-2 font-medium text-unclear-fg">
              PLAN_PROMPT.md is not counted: approve this brief in Read-back first.
            </span>
          )}
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-2 font-medium">Models</legend>
            <div className="grid grid-cols-2 gap-2">
              {TOKEN_MODEL_IDS.map((id) => {
                const Icon = icons[id];
                const cfg = TOKEN_PRICING.models[id];
                const checked = selected.includes(id);
                const locked = !checked && selected.length === maxModels;
                return (
                  <label key={id} className={locked ? "cursor-not-allowed opacity-60" : "cursor-pointer"}>
                    <input type="checkbox" checked={checked} disabled={locked} aria-describedby={selectHintId}
                      onChange={() => setSelected(checked ? selected.filter((m) => m !== id) : [...selected, id])}
                      className="peer sr-only" />
                    <span className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background/60 px-2 text-xs peer-checked:border-primary peer-checked:bg-accent peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      <span className="min-w-0 break-words">{cfg.sku}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            <p id={selectHintId} className="text-xs text-muted-foreground">
              {selected.length === maxModels ? "Remove a model to add another." : "Select up to three models."}
            </p>
          </fieldset>

          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-2 font-medium">Response budget</legend>
            <div className="grid grid-cols-3 rounded-xl border border-border bg-background/60 p-0.5">
              {presets.map((option) => (
                <label key={option} className="cursor-pointer">
                  <input type="radio" name={presetGroup} value={option} checked={preset === option}
                    onChange={() => setPreset(option)} className="peer sr-only" />
                  <span className="flex min-h-11 flex-col items-center justify-center rounded-lg px-1 text-xs peer-checked:bg-primary peer-checked:font-semibold peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                    {option}
                    <span className="tabular-nums">{format.format(OUTPUT_BUDGETS[option])}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Each selected model uses the same output budget.</p>
          </fieldset>
        </div>

        <div aria-live="polite" className="space-y-2">
          {selected.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border bg-background/60">
              <table className="w-full text-left text-xs tabular-nums sm:text-sm">
                <caption className="sr-only">Token budget by model</caption>
                <thead className="border-b border-border">
                  <tr>
                    <th className="px-2 py-2 sm:px-4" scope="col">Estimate</th>
                    {selected.map((id) => (
                      <th className="px-2 py-2 text-right sm:px-4" key={id} scope="col">{TOKEN_PRICING.models[id].sku}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th className="px-2 py-2 font-normal sm:px-4" scope="row">Input tokens</th>
                    {selected.map((id) => <td className="px-2 py-2 text-right sm:px-4" key={id}>{format.format(estimate.models[id].input)}</td>)}
                  </tr>
                  <tr>
                    <th className="px-2 py-2 font-normal sm:px-4" scope="row">Output token budget</th>
                    {selected.map((id) => <td className="px-2 py-2 text-right sm:px-4" key={id}>{format.format(outputBudget)}</td>)}
                  </tr>
                  <tr className="border-t border-border font-semibold">
                    <th className="px-2 py-2 sm:px-4" scope="row">Estimated total</th>
                    {selected.map((id) => <td className="px-2 py-2 text-right sm:px-4" key={id}>{format.format(estimate.models[id].total)}</td>)}
                  </tr>
                  <tr>
                    <th className="px-2 py-2 font-normal sm:px-4" scope="row">Estimated cost (USD)</th>
                    {selected.map((id) => <td className="px-2 py-2 text-right sm:px-4" key={id}>{usd(estimate.models[id].costUsd)}</td>)}
                  </tr>
                  <tr>
                    <th className="px-2 py-2 font-normal sm:px-4" scope="row">Context window used</th>
                    {selected.map((id) => (
                      <td className="px-2 py-2 text-right sm:px-4" key={id}>
                        {estimate.models[id].contextUsedPct.toFixed(1)}% of {format.format(TOKEN_PRICING.models[id].contextWindow)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-muted-foreground">Select a model to see its token budget.</p>}
          {warnings.map((id) => (
            <p key={id} role="status" className="flex items-start gap-2 rounded-lg border border-unclear-fg/35 bg-unclear-bg px-3 py-2 text-sm font-medium text-unclear-fg">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>
                {estimate.models[id].warning === "over"
                  ? `Over the ${TOKEN_PRICING.models[id].sku} context limit. Use the compact hand-off or split the work.`
                  : `Near the ${TOKEN_PRICING.models[id].sku} context limit (80% or more used).`}
              </span>
            </p>
          ))}
        </div>

        <section aria-labelledby={presetGroup + "-sections"} className="space-y-2">
          <h3 id={presetGroup + "-sections"} className="font-medium">Largest sections</h3>
          <ol className="space-y-1 text-sm">
            {estimate.largestSections.map((row) => (
              <li key={row.file + row.title} className="flex justify-between gap-3 tabular-nums">
                <span className="min-w-0 break-words">{row.title} <span className="text-xs text-muted-foreground">{row.file}</span></span>
                <span className="shrink-0">{format.format(row.tokens)}</span>
              </li>
            ))}
          </ol>
        </section>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background/60 p-3">
          <Button variant="outline" className="min-h-11"
            onClick={() => onDownloadCompact("COMPACT_HANDOFF.md", compact.combined)}>
            <Download aria-hidden="true" />
            Download compact hand-off (COMPACT_HANDOFF.md)
          </Button>
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold tabular-nums">
            Saves about {format.format(compact.savedTokens)} tokens ({Math.round(compact.savedPct)}%)
          </span>
          <p className="w-full text-xs text-muted-foreground">
            Lists every point once and drops repeated boilerplate. Every Confirmed requirement is kept.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
