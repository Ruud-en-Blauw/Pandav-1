import { NextResponse } from "next/server";
import type { z } from "zod";
import {
  AiBlockedError,
  AiInvalidError,
  AiNotConfiguredError,
  AiQuotaError,
  AiTimeoutError,
  AiTransientError,
  aiSignalStore,
  getDefaultTimeoutMs,
} from "./provider";
import type { ApiErrorCode } from "./schemas";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number
): NextResponse {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: NO_STORE }
  );
}

const MAX_JSON_BODY_BYTES = 65_536;

export async function readJsonWithCap(
  req: Request,
  maxBytes = MAX_JSON_BODY_BYTES
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return {
      ok: false,
      response: apiError("BAD_INPUT", "Content-Type must be application/json", 400),
    };
  }

  if (req.body === null) {
    return {
      ok: false,
      response: apiError("BAD_INPUT", "Invalid JSON body", 400),
    };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return {
          ok: false,
          response: apiError("BAD_INPUT", "Request body exceeds size limit", 413),
        };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    return {
      ok: false,
      response: apiError("BAD_INPUT", "Invalid JSON body", 400),
    };
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder().decode(combined);
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return {
      ok: false,
      response: apiError("BAD_INPUT", "Invalid JSON body", 400),
    };
  }
}

export async function parseAndRunAiRoute<TReq, TRes>(
  req: Request,
  reqSchema: z.ZodType<TReq>,
  resSchema: z.ZodType<TRes>,
  handler: (input: TReq) => Promise<TRes>,
  routeTimeoutMs?: number
): Promise<NextResponse> {
  const readResult = await readJsonWithCap(req, MAX_JSON_BODY_BYTES);
  if (!readResult.ok) {
    return readResult.response;
  }
  const body = readResult.data;

  const parsed = reqSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("BAD_INPUT", "Invalid request payload", 400);
  }

  const timeoutMs = routeTimeoutMs ?? getDefaultTimeoutMs();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Aborts the upstream AI fetch on client disconnect or timeout.
  const upstream = new AbortController();
  const onClientAbort = () => upstream.abort();
  if (req.signal?.aborted) upstream.abort();
  else req.signal?.addEventListener("abort", onClientAbort, { once: true });

  try {
    const rawResult = await Promise.race([
      aiSignalStore.run(upstream.signal, () => handler(parsed.data)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          upstream.abort();
          reject(new AiTimeoutError());
        }, timeoutMs);
      }),
    ]);

    const validated = resSchema.safeParse(rawResult);
    if (!validated.success) {
      // Field paths only: never log the request or the model's text.
      console.warn(
        "[ai] response failed route schema:",
        validated.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.code}`).join("; ")
      );
      return apiError("AI_INVALID", "Invalid AI response", 502);
    }

    return NextResponse.json(validated.data, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof AiTimeoutError) {
      return apiError("AI_TIMEOUT", "AI request timed out", 504);
    }
    if (err instanceof AiInvalidError) {
      console.warn("[ai] invalid provider response:", err.message.slice(0, 500));
      return apiError("AI_INVALID", "Invalid AI response", 502);
    }
    if (err instanceof AiNotConfiguredError) {
      return apiError("AI_NOT_CONFIGURED", "AI provider is not configured", 503);
    }
    if (err instanceof AiBlockedError) {
      return apiError("AI_BLOCKED", "The AI could not process this content", 422);
    }
    if (err instanceof AiQuotaError) {
      return apiError("AI_QUOTA", "AI quota exceeded, try again later", 503);
    }
    if (err instanceof AiTransientError && err.status === 429) {
      return apiError(
        "RATE_LIMITED",
        "AI provider rate limit exceeded",
        429
      );
    }
    return apiError("INTERNAL", "Internal server error", 500);
  } finally {
    if (timer) clearTimeout(timer);
    req.signal?.removeEventListener("abort", onClientAbort);
  }
}
