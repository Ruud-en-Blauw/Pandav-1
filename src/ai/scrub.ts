const SENSITIVE_KEYS = new Set([
  "request",
  "answer",
  "intake",
  "points",
  "questions",
  "quote",
  "clientQuestions",
  "corrections",
  "body",
  "payload",
  "message",
  "history",
  "reply",
  "buddyChat",
  "citations",
  "suggestedActions",
  "brief",
]);

function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = scrubValue(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export interface SentryLikeEvent {
  request?: {
    data?: unknown;
    headers?: Record<string, string>;
    query_string?: string;
  };
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  breadcrumbs?: Array<{ data?: Record<string, unknown>; message?: string }>;
  [key: string]: unknown;
}

/**
 * Sentry `beforeSend` scrubber ensuring no client request text, answers,
 * or brief content ever leaves the app in error reports (SoT §2.6, §14).
 */
export function scrubSentryEvent<T extends SentryLikeEvent>(event: T): T {
  const cloned = { ...event };

  if (cloned.request) {
    cloned.request = {
      ...cloned.request,
      data: cloned.request.data !== undefined ? "[REDACTED]" : undefined,
    };
    if (cloned.request.headers) {
      const headers = { ...cloned.request.headers };
      delete headers.authorization;
      delete headers.cookie;
      cloned.request.headers = headers;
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
