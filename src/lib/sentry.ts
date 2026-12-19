const SENSITIVE_KEYS = new Set([
  "request",
  "answer",
  "client_request",
  "user_answer",
  "quote",
  "points",
  "questions",
  "intake",
  "body",
  "payload",
  "brief",
  "state",
  "title",
  "content",
  "text",
  "prompt",
]);

function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = scrubValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export interface SentryLikeEvent {
  message?: string;
  request?: {
    data?: unknown;
    headers?: Record<string, string>;
    url?: string;
  };
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  breadcrumbs?: Array<{ message?: string; data?: Record<string, unknown> }>;
  [key: string]: unknown;
}

/**
 * Scrubs any client request text, answers, or PII before sending an event to Sentry.
 * Enforces SoT §2.6: "No logging of request text anywhere."
 */
export function beforeSendScrubber<T extends SentryLikeEvent>(event: T): T {
  const cloned = structuredClone(event);

  if (cloned.request) {
    if ("data" in cloned.request) {
      cloned.request.data = "[REDACTED]";
    }
    if (cloned.request.headers) {
      const cleanHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(cloned.request.headers)) {
        const lower = k.toLowerCase();
        cleanHeaders[k] =
          lower === "authorization" || lower === "cookie" ? "[REDACTED]" : v;
      }
      cloned.request.headers = cleanHeaders;
    }
  }

  if (cloned.extra) {
    cloned.extra = scrubValue(cloned.extra) as Record<string, unknown>;
  }
  if (cloned.contexts) {
    cloned.contexts = scrubValue(cloned.contexts) as Record<string, unknown>;
  }
  if (Array.isArray(cloned.breadcrumbs)) {
    cloned.breadcrumbs = cloned.breadcrumbs.map((b) => ({
      ...b,
      data: b.data
        ? (scrubValue(b.data) as Record<string, unknown>)
        : undefined,
    }));
  }

  return cloned;
}

export function getSentryConfig(runtime: "client" | "server") {
  const dsn =
    runtime === "client"
      ? process.env.NEXT_PUBLIC_SENTRY_DSN
      : process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;

  return {
    dsn: dsn || undefined,
    enabled: Boolean(dsn),
    environment: process.env.NEXT_PUBLIC_APP_ENV ?? process.env.NODE_ENV ?? "development",
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
    beforeSend: beforeSendScrubber,
  };
}
