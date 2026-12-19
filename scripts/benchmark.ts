import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { getProvider } from "../src/ai/provider";
import { ExtractResponseSchema } from "../src/ai/schemas";
import type { Brief, Point } from "../src/engine/types";
import { normalise, verifyQuote } from "../src/engine/verify";

interface CandidateModel {
  provider: string;
  model: string;
  inputCostPer1M: number;
  outputCostPer1M: number;
}

const CANDIDATES: CandidateModel[] = [
  { provider: "mock", model: "mock-fixture-v1", inputCostPer1M: 0, outputCostPer1M: 0 },
  { provider: "openai", model: "gpt-4o-mini", inputCostPer1M: 0.15, outputCostPer1M: 0.6 },
  { provider: "anthropic", model: "claude-3-5-haiku-latest", inputCostPer1M: 0.8, outputCostPer1M: 4.0 },
  { provider: "gemini", model: "gemini-2.5-flash", inputCostPer1M: 0.15, outputCostPer1M: 0.6 },
];

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function loadCases(): Array<{ name: string; request: string; expectedPoints: Point[] }> {
  const root = process.cwd();
  const requestsDir = path.join(root, "fixtures", "requests");
  const labelsDir = path.join(root, "fixtures", "labels");
  const mockBriefsDir = path.join(root, "fixtures", "mockBriefs");

  const files = existsSync(requestsDir)
    ? readdirSync(requestsDir).filter((f) => f.endsWith(".txt"))
    : [];

  return files.map((file) => {
    const name = file.replace(/\.txt$/, "");
    const request = readFileSync(path.join(requestsDir, file), "utf8");
    let expectedPoints: Point[] = [];

    const labelPath = path.join(labelsDir, `${name}.json`);
    const mockPath = path.join(mockBriefsDir, `${name}.json`);
    if (existsSync(labelPath)) {
      const parsed = JSON.parse(readFileSync(labelPath, "utf8")) as { points?: Point[] };
      expectedPoints = parsed.points ?? [];
    } else if (existsSync(mockPath)) {
      const parsed = JSON.parse(readFileSync(mockPath, "utf8")) as Brief;
      expectedPoints = parsed.points ?? [];
    }

    return { name, request, expectedPoints };
  });
}

function computeRecall(expected: Point[], actual: Point[]): number {
  if (expected.length === 0) return 1;
  const actualNorms = actual.map((p) => normalise(p.text));
  let matched = 0;
  for (const exp of expected) {
    const expNorm = normalise(exp.text);
    const expTokens = new Set(expNorm.split(" ").filter((t) => t.length > 3));
    const hit = actualNorms.some((act) => {
      if (act.includes(expNorm) || expNorm.includes(act)) return true;
      let overlap = 0;
      for (const tok of expTokens) {
        if (act.includes(tok)) overlap += 1;
      }
      return expTokens.size > 0 && overlap / expTokens.size >= 0.5;
    });
    if (hit) matched += 1;
  }
  return matched / expected.length;
}

async function runCandidate(candidate: CandidateModel) {
  const cases = loadCases();
  if (cases.length === 0) {
    console.log("No fixture requests found in fixtures/requests/");
    return;
  }

  process.env.AI_PROVIDER = candidate.provider;
  process.env.AI_MODEL = candidate.model;

  const provider = getProvider();
  const latencies: number[] = [];
  let schemaFailures = 0;
  let totalPoints = 0;
  let invalidQuotes = 0;
  let recallSum = 0;

  for (const c of cases) {
    const start = performance.now();
    try {
      const raw = await provider.extract({ request: c.request });
      const parsed = ExtractResponseSchema.safeParse(raw);
      if (!parsed.success) {
        schemaFailures += 1;
        continue;
      }

      const brief: Brief = {
        version: 2,
        request: c.request,
        intake: { who: "", action: "", byWhen: "" },
        points: parsed.data.points,
        questions: [],
        clientQuestions: [],
        team: [],
        tasks: [],
        buddyChat: [],
        clarity: 0,
        readback: { status: "draft", corrections: [] },
        createdAt: "",
        updatedAt: "",
      };

      for (const pt of parsed.data.points) {
        totalPoints += 1;
        if (pt.evidence?.quote && !verifyQuote(pt.evidence.quote, brief)) {
          invalidQuotes += 1;
        }
      }

      recallSum += computeRecall(c.expectedPoints, parsed.data.points);
    } catch {
      schemaFailures += 1;
    } finally {
      latencies.push(performance.now() - start);
    }
  }

  latencies.sort((a, b) => a - b);
  const avgRecall = (recallSum / cases.length) * 100;
  const schemaFailRate = (schemaFailures / cases.length) * 100;
  const invalidQuoteRate = totalPoints > 0 ? (invalidQuotes / totalPoints) * 100 : 0;
  const estCostPerReq =
    (1200 / 1_000_000) * candidate.inputCostPer1M +
    (800 / 1_000_000) * candidate.outputCostPer1M;

  console.log(
    [
      `Model: ${candidate.provider}/${candidate.model}`,
      `  Cases: ${cases.length}`,
      `  Recall: ${avgRecall.toFixed(1)}%`,
      `  Invalid-quote rate: ${invalidQuoteRate.toFixed(1)}%`,
      `  Schema-failure rate: ${schemaFailRate.toFixed(1)}%`,
      `  Latency p50/p95: ${percentile(latencies, 50).toFixed(0)}ms / ${percentile(latencies, 95).toFixed(0)}ms`,
      `  Est. cost/request: $${estCostPerReq.toFixed(6)}`,
    ].join("\n")
  );
}

async function main() {
  const hasApiKey = Boolean(process.env.AI_API_KEY);
  const targets = hasApiKey
    ? CANDIDATES.filter((c) => c.provider === (process.env.AI_PROVIDER ?? "openai") || c.provider === "mock")
    : CANDIDATES.filter((c) => c.provider === "mock");

  for (const candidate of targets) {
    await runCandidate(candidate);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
