// Versioned model table behind the token estimator. Edit here only; the UI shows `lastChecked`.
// No tokenizer package is installed, so counts come from the calibrated approximation below,
// not from each vendor's real tokenizer. Prices are USD per 1M tokens as configured on `lastChecked`.

export type TokenModel = "gpt" | "claude" | "gemini" | "deepseek";

export type ModelPricing = {
  /** Concrete SKU shown to the user. */
  sku: string;
  provider: string;
  /** Maximum input context in tokens. */
  contextWindow: number;
  inputPer1M: number;
  outputPer1M: number;
  /** Characters per token for ordinary word pieces (higher means fewer tokens). */
  wordChars: number;
  /** Cost of one punctuation or symbol character, in tokens. */
  symbolWeight: number;
};

export const TOKEN_PRICING = {
  version: "2026-12-15.1",
  lastChecked: "2026-12-15",
  /** Documented tolerance of the approximation against the bakery reference counts. */
  tolerance: 0.15,
  models: {
    gpt: { sku: "GPT-4o", provider: "OpenAI", contextWindow: 128_000, inputPer1M: 2.5, outputPer1M: 10, wordChars: 4.7, symbolWeight: 0.7 },
    claude: { sku: "Claude Sonnet 4", provider: "Anthropic", contextWindow: 200_000, inputPer1M: 3, outputPer1M: 15, wordChars: 4.5, symbolWeight: 0.75 },
    gemini: { sku: "Gemini 2.5 Pro", provider: "Google", contextWindow: 1_048_576, inputPer1M: 1.25, outputPer1M: 10, wordChars: 4.6, symbolWeight: 0.72 },
    deepseek: { sku: "DeepSeek-V3", provider: "DeepSeek", contextWindow: 128_000, inputPer1M: 0.27, outputPer1M: 1.1, wordChars: 4.8, symbolWeight: 0.68 },
  } satisfies Record<TokenModel, ModelPricing>,
} as const;

export const TOKEN_MODEL_IDS = Object.keys(TOKEN_PRICING.models) as TokenModel[];
export const OUTPUT_BUDGETS = { Short: 256, Standard: 768, Detailed: 1536 } as const;
export type OutputPreset = keyof typeof OUTPUT_BUDGETS;
