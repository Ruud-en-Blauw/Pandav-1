import { AsyncLocalStorage } from "node:async_hooks";
import type { z } from "zod";
import {
  EXTRACTION_TEMPERATURE,
  extractionSystemPrompt,
  formatExtractionInput,
} from "./prompts/extract";
import {
  BUDDY_CHAT_TEMPERATURE,
  buddyChatSystemPrompt,
  formatBuddyChatInput,
} from "./prompts/buddyChat";
import {
  FOLLOWUP_TEMPERATURE,
  followupSystemPrompt,
  formatFollowupInput,
} from "./prompts/followup";
import {
  formatQuestionInput,
  QUESTION_TEMPERATURE,
  questionSystemPrompt,
} from "./prompts/question";
import {
  formatTeamSplitInput,
  TEAM_SPLIT_TEMPERATURE,
  teamSplitSystemPrompt,
} from "./prompts/teamSplit";
import {
  type BuddyChatModelResponse,
  BuddyChatModelResponseSchema,
  type BuddyChatRequest,
  type ExtractRequest,
  type ExtractResponse,
  ExtractResponseSchema,
  type FollowupRequest,
  type FollowupResponse,
  FollowupResponseSchema,
  type QuestionRequest,
  type QuestionResponse,
  QuestionResponseSchema,
  type TeamSplitRequest,
  type TeamSplitResponse,
  TeamSplitResponseSchema,
} from "./schemas";
import { mockProvider } from "./mockProvider";

export interface CompleteOptions<T> {
  system: string;
  user: string;
  schema: z.ZodType<T>;
  temperature?: number;
  timeoutMs?: number;
  maxTokens?: number;
}

export interface AiProvider {
  complete<T>(options: CompleteOptions<T>): Promise<T>;
  extract(input: ExtractRequest): Promise<ExtractResponse>;
  question(input: QuestionRequest): Promise<QuestionResponse>;
  followup(input: FollowupRequest): Promise<FollowupResponse>;
  teamSplit(input: TeamSplitRequest): Promise<TeamSplitResponse>;
  buddyChat(input: BuddyChatRequest): Promise<BuddyChatModelResponse>;
}

/** Request-scoped abort signal so an aborted request cancels the upstream fetch. */
export const aiSignalStore = new AsyncLocalStorage<AbortSignal>();

export class AiTimeoutError extends Error {
  constructor(message = "AI request timed out") {
    super(message);
    this.name = "AiTimeoutError";
  }
}

export class AiInvalidError extends Error {
  constructor(message = "AI response failed schema validation") {
    super(message);
    this.name = "AiInvalidError";
  }
}

export class AiTransientError extends Error {
  constructor(
    public readonly status: number,
    message = `Upstream AI error (${status})`
  ) {
    super(message);
    this.name = "AiTransientError";
  }
}

export class AiNotConfiguredError extends Error {
  constructor(message = "AI provider is not configured") {
    super(message);
    this.name = "AiNotConfiguredError";
  }
}

export class AiBlockedError extends Error {
  constructor(message = "AI response was blocked by safety filters") {
    super(message);
    this.name = "AiBlockedError";
  }
}

export class AiQuotaError extends Error {
  constructor(message = "AI provider quota exceeded") {
    super(message);
    this.name = "AiQuotaError";
  }
}

/** Per-route upstream timeouts (ms). AI_TIMEOUT_MS overrides all when set. */
export const ROUTE_TIMEOUT_MS = {
  extract: 25000,
  question: 15000,
  followup: 15000,
  "buddy-chat": 12000,
  "team-split": 30000,
} as const;

export function resolveTimeoutMs(route: keyof typeof ROUTE_TIMEOUT_MS): number {
  const envTimeout = Number(process.env.AI_TIMEOUT_MS);
  if (Number.isFinite(envTimeout) && envTimeout > 0) return envTimeout;
  return ROUTE_TIMEOUT_MS[route];
}

export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

/** Thinking config by model id. Never returns both budget and level. */
export function geminiThinkingConfig(
  model: string
): Record<string, unknown> | undefined {
  const m = model.toLowerCase();
  if (m.startsWith("gemini-2.5-flash")) return { thinkingBudget: 0 };
  if (m.startsWith("gemini-3") || m.startsWith("gemini-4")) {
    return { thinkingLevel: "minimal" };
  }
  return undefined;
}

function resolveBaseUrl(fallback: string): string {
  const raw = (process.env.AI_BASE_URL ?? "").trim();
  if (!raw) return fallback;
  if (raw.startsWith("https://")) return raw;
  const env = process.env.NODE_ENV;
  if (
    (env === "test" || env === "development") &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(raw)
  ) {
    return raw;
  }
  throw new AiNotConfiguredError("AI_BASE_URL must be an https URL");
}

export function getDefaultTimeoutMs(): number {
  const envTimeout = Number(process.env.AI_TIMEOUT_MS);
  return Number.isFinite(envTimeout) && envTimeout > 0 ? envTimeout : 30000;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

function formatZodError(error: z.ZodError): string {
  return error.issues
    .slice(0, 8)
    .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
    .join("; ");
}

async function callUpstreamJson(params: {
  providerName: string;
  apiKey: string;
  model: string;
  system: string;
  user: string;
  temperature: number;
  timeoutMs: number;
  maxTokens?: number;
}): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const requestSignal = aiSignalStore.getStore();
  const onRequestAbort = () => controller.abort();
  if (requestSignal) {
    if (requestSignal.aborted) controller.abort();
    else requestSignal.addEventListener("abort", onRequestAbort, { once: true });
  }

  try {
    let url: string;
    let headers: Record<string, string>;
    let body: unknown;

    if (params.providerName === "anthropic") {
      url = resolveBaseUrl("https://api.anthropic.com/v1/messages");
      headers = {
        "content-type": "application/json",
        "x-api-key": params.apiKey,
        "anthropic-version": "2023-06-01",
      };
      body = {
        model: params.model,
        max_tokens: params.maxTokens ?? 4096,
        temperature: params.temperature,
        system: params.system,
        messages: [{ role: "user", content: params.user }],
      };
    } else if (params.providerName === "gemini") {
      const base = resolveBaseUrl(
        "https://generativelanguage.googleapis.com/v1beta"
      );
      const thinking = geminiThinkingConfig(params.model);
      url = `${base}/models/${encodeURIComponent(params.model)}:generateContent`;
      headers = { "content-type": "application/json", "x-goog-api-key": params.apiKey };
      body = {
        systemInstruction: { parts: [{ text: params.system }] },
        contents: [{ role: "user", parts: [{ text: params.user }] }],
        generationConfig: {
          temperature: params.temperature,
          ...(params.maxTokens ? { maxOutputTokens: params.maxTokens } : {}),
          responseMimeType: "application/json",
          ...(thinking ? { thinkingConfig: thinking } : {}),
        },
      };
    } else {
      // Default: OpenAI-compatible chat completions
      url = resolveBaseUrl("https://api.openai.com/v1/chat/completions");
      headers = {
        "content-type": "application/json",
        authorization: `Bearer ${params.apiKey}`,
      };
      body = {
        model: params.model,
        temperature: params.temperature,
        ...(params.maxTokens ? { max_tokens: params.maxTokens } : {}),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: params.system },
          { role: "user", content: params.user },
        ],
      };
    }

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (res.status === 429) {
      if (params.providerName === "gemini") throw new AiQuotaError();
      throw new AiTransientError(res.status);
    }
    if (res.status >= 500) {
      throw new AiTransientError(res.status);
    }

    if (!res.ok) {
      throw new Error(`AI provider returned HTTP ${res.status}`);
    }

    const payload = (await res.json()) as Record<string, unknown>;
    let textContent: string | undefined;

    if (params.providerName === "anthropic") {
      const content = payload.content as Array<{ text?: string }> | undefined;
      textContent = content?.[0]?.text;
    } else if (params.providerName === "gemini") {
      const feedback = payload.promptFeedback as
        | { blockReason?: string }
        | undefined;
      if (feedback?.blockReason) throw new AiBlockedError();
      const candidates = payload.candidates as
        | Array<{
            finishReason?: string;
            content?: {
              parts?: Array<{ text?: string; thought?: boolean }>;
            };
          }>
        | undefined;
      const cand = candidates?.[0];
      if (cand?.finishReason === "SAFETY") throw new AiBlockedError();
      if (cand?.finishReason === "MAX_TOKENS") {
        throw new AiInvalidError("AI response truncated (MAX_TOKENS)");
      }
      textContent = cand?.content?.parts
        ?.filter((part) => !part.thought && typeof part.text === "string")
        .map((part) => part.text)
        .join("");
    } else {
      const choices = payload.choices as
        | Array<{ message?: { content?: string } }>
        | undefined;
      textContent = choices?.[0]?.message?.content;
    }

    if (!textContent) {
      throw new AiInvalidError("AI provider returned empty content");
    }

    try {
      return JSON.parse(stripJsonFences(textContent));
    } catch {
      throw new AiInvalidError("AI provider returned non-JSON content");
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new AiTimeoutError();
    }
    throw err;
  } finally {
    clearTimeout(timer);
    requestSignal?.removeEventListener("abort", onRequestAbort);
  }
}

export async function completeWithRetry<T>(
  rawCall: (userPrompt: string, timeoutMs: number) => Promise<unknown>,
  options: CompleteOptions<T>,
  maxTransientRetries = 2
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? getDefaultTimeoutMs();
  const deadline = Date.now() + timeoutMs;

  const invokeWithBackoff = async (prompt: string): Promise<unknown> => {
    let attempt = 0;
    while (true) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new AiTimeoutError();
      }
      try {
        return await rawCall(prompt, remaining);
      } catch (err) {
        if (err instanceof AiTransientError && attempt < maxTransientRetries) {
          attempt += 1;
          const baseDelay = process.env.NODE_ENV === "test" ? 10 : 500;
          const backoffMs = Math.min(baseDelay * 2 ** (attempt - 1), remaining);
          if (backoffMs > 0) {
            await sleep(backoffMs);
          }
          continue;
        }
        throw err;
      }
    }
  };

  let firstValidationError = "";
  try {
    const firstRaw = await invokeWithBackoff(options.user);
    const firstParsed = options.schema.safeParse(firstRaw);
    if (firstParsed.success) {
      return firstParsed.data;
    }
    firstValidationError = formatZodError(firstParsed.error);
  } catch (err) {
    if (!(err instanceof AiInvalidError)) {
      throw err;
    }
    firstValidationError = err.message;
  }

  // Retry once with the validation error appended (SoT §9)
  const retryPrompt = `${options.user}\n\nPrevious output failed validation (${firstValidationError}). Return valid JSON matching the schema only.`;
  const secondRaw = await invokeWithBackoff(retryPrompt);
  const secondParsed = options.schema.safeParse(secondRaw);
  if (!secondParsed.success) {
    throw new AiInvalidError(
      `AI response failed schema validation after retry: ${formatZodError(secondParsed.error)}`
    );
  }
  return secondParsed.data;
}

function createFetchProvider(providerName: string): AiProvider {
  const isGemini = providerName === "gemini";
  const apiKey =
    (isGemini ? process.env.GEMINI_API_KEY || process.env.AI_API_KEY : process.env.AI_API_KEY) ??
    "";
  const model =
    process.env.AI_MODEL || (isGemini ? DEFAULT_GEMINI_MODEL : "");
  if (!apiKey || !model) {
    throw new AiNotConfiguredError(
      "AI API key and AI_MODEL must be set for real AI provider"
    );
  }
  const retries = isGemini ? 1 : 2;

  const provider: AiProvider = {
    async complete<T>(options: CompleteOptions<T>): Promise<T> {
      return completeWithRetry(
        (userPrompt, timeoutMs) =>
          callUpstreamJson({
            providerName,
            apiKey,
            model,
            system: options.system,
            user: userPrompt,
            temperature: options.temperature ?? 0.2,
            timeoutMs,
            maxTokens: options.maxTokens,
          }),
        options,
        retries
      );
    },

    extract(input: ExtractRequest): Promise<ExtractResponse> {
      return provider.complete({
        system: extractionSystemPrompt,
        user: formatExtractionInput(input.request, input.intake),
        schema: ExtractResponseSchema,
        temperature: EXTRACTION_TEMPERATURE,
        timeoutMs: resolveTimeoutMs("extract"),
      });
    },

    question(input: QuestionRequest): Promise<QuestionResponse> {
      return provider.complete({
        system: questionSystemPrompt,
        user: formatQuestionInput(input),
        schema: QuestionResponseSchema,
        temperature: QUESTION_TEMPERATURE,
        timeoutMs: resolveTimeoutMs("question"),
      });
    },

    followup(input: FollowupRequest): Promise<FollowupResponse> {
      return provider.complete({
        system: followupSystemPrompt,
        user: formatFollowupInput(input),
        schema: FollowupResponseSchema,
        temperature: FOLLOWUP_TEMPERATURE,
        timeoutMs: resolveTimeoutMs("followup"),
      });
    },

    teamSplit(input: TeamSplitRequest): Promise<TeamSplitResponse> {
      return provider.complete({
        system: teamSplitSystemPrompt,
        user: formatTeamSplitInput(input),
        schema: TeamSplitResponseSchema,
        temperature: TEAM_SPLIT_TEMPERATURE,
        timeoutMs: resolveTimeoutMs("team-split"),
      });
    },

    buddyChat(input: BuddyChatRequest): Promise<BuddyChatModelResponse> {
      return provider.complete({
        system: buddyChatSystemPrompt,
        user: formatBuddyChatInput(input),
        schema: BuddyChatModelResponseSchema,
        temperature: BUDDY_CHAT_TEMPERATURE,
        timeoutMs: resolveTimeoutMs("buddy-chat"),
        maxTokens: 1024,
      });
    },
  };

  return provider;
}

export function getProvider(): AiProvider {
  const explicit = (process.env.AI_PROVIDER ?? "").trim().toLowerCase();
  if (!explicit) {
    if (process.env.GEMINI_API_KEY || process.env.AI_API_KEY) {
      return createFetchProvider("gemini");
    }
    if (process.env.NODE_ENV === "production") {
      throw new AiNotConfiguredError();
    }
    return mockProvider;
  }
  if (explicit === "mock") {
    return mockProvider;
  }
  if (
    explicit === "openai" ||
    explicit === "anthropic" ||
    explicit === "gemini"
  ) {
    return createFetchProvider(explicit);
  }
  throw new Error(`Unsupported AI_PROVIDER: ${explicit}`);
}

/** Name of the active provider without constructing it. Never throws. */
export function getProviderName(): string {
  const explicit = (process.env.AI_PROVIDER ?? "").trim().toLowerCase();
  if (explicit) return explicit;
  if (process.env.GEMINI_API_KEY || process.env.AI_API_KEY) return "gemini";
  return "mock";
}
