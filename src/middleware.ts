import { NextResponse, type NextRequest } from "next/server";

const MAX_API_BODY_BYTES = 64 * 1024; // 64 KB
const DEFAULT_RATE_LIMIT_PER_MIN = 20;

type RateBucket = { count: number; resetAt: number };
const memoryBuckets = new Map<string, RateBucket>();

function buildCsp(isProd: boolean): string {
  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.ingest.sentry.io https://*.sentry.io",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

const isProdEnv = process.env.NODE_ENV === "production";

export const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": buildCsp(isProdEnv),
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-Content-Type-Options": "nosniff",
  ...(isProdEnv
    ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }
    : {}),
};

function applySecurityHeaders(res: NextResponse): NextResponse {
  const isProd = process.env.NODE_ENV === "production";
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    res.headers.set(key, value);
  }
  res.headers.set("Content-Security-Policy", buildCsp(isProd));
  if (isProd) {
    res.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  } else {
    res.headers.delete("Strict-Transport-Security");
  }
  return res;
}

const VALID_IP_RE = /^[0-9a-fA-F:.]{1,64}$/;

function sanitizeIp(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return VALID_IP_RE.test(trimmed) ? trimmed : null;
}

function getClientIp(req: NextRequest): string {
  if (process.env.VERCEL === "1") {
    const vercelIp = sanitizeIp(
      req.headers.get("x-vercel-forwarded-for")?.split(",")[0]
    );
    if (vercelIp) return vercelIp;
  }
  if (process.env.TRUST_PROXY === "1") {
    const forwarded = sanitizeIp(
      req.headers.get("x-forwarded-for")?.split(",")[0]
    );
    if (forwarded) return forwarded;
    const realIp = sanitizeIp(req.headers.get("x-real-ip") ?? undefined);
    if (realIp) return realIp;
  }
  return "direct-client";
}

function getRateLimitPerMin(): number {
  const raw = Number(process.env.RATE_LIMIT_PER_MIN);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_RATE_LIMIT_PER_MIN;
}

async function checkRateLimit(
  ip: string,
  limit: number
): Promise<{ allowed: boolean; remaining: number; resetSeconds: number }> {
  const now = Date.now();
  const windowMs = 60_000;
  const bucketId = Math.floor(now / windowMs);
  const resetSeconds = Math.ceil(((bucketId + 1) * windowMs - now) / 1000);

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (upstashUrl && upstashToken) {
    const safeIp = VALID_IP_RE.test(ip) ? ip : "direct-client";
    const key = `briefready:rl:${safeIp}:${bucketId}`;
    try {
      const res = await fetch(`${upstashUrl.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${upstashToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, "120", "NX"],
        ]),
        // Never let a slow Upstash stall every /api request.
        signal: AbortSignal.timeout(500),
      });

      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result ?? 1);
        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetSeconds,
        };
      }
    } catch {
      // Fail open to in-memory fallback if Upstash is unreachable
    }
  }

  const memKey = `${ip}:${bucketId}`;
  const existing = memoryBuckets.get(memKey);
  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(memKey, { count: 1, resetAt: now + windowMs });
    if (memoryBuckets.size > 1000) {
      for (const [k, v] of memoryBuckets.entries()) {
        if (v.resetAt <= now) memoryBuckets.delete(k);
      }
      while (memoryBuckets.size > 1000) {
        const oldest = memoryBuckets.keys().next().value;
        if (oldest === undefined) break;
        memoryBuckets.delete(oldest);
      }
    }
    return { allowed: true, remaining: limit - 1, resetSeconds };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetSeconds,
  };
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Internal pages: a real 404 status in production (the page also calls notFound()).
  if (
    (pathname === "/dev" || pathname.startsWith("/dev/")) &&
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PUBLIC_APP_ENV !== "development"
  ) {
    const url = req.nextUrl.clone();
    url.pathname = "/__not-found__";
    return applySecurityHeaders(NextResponse.rewrite(url, { status: 404 }));
  }

  if (pathname.startsWith("/api/")) {
    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_API_BODY_BYTES) {
      return applySecurityHeaders(
        NextResponse.json(
          {
            error: {
              code: "BAD_INPUT",
              message: "Request body exceeds size limit",
            },
          },
          { status: 413 }
        )
      );
    }

    const limit = getRateLimitPerMin();
    const ip = getClientIp(req);
    const rl = await checkRateLimit(ip, limit);

    if (!rl.allowed) {
      const res = NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "Too many requests. Please wait a minute and try again.",
          },
        },
        { status: 429 }
      );
      res.headers.set("Retry-After", String(rl.resetSeconds));
      res.headers.set("X-RateLimit-Limit", String(limit));
      res.headers.set("X-RateLimit-Remaining", "0");
      return applySecurityHeaders(res);
    }

    const res = NextResponse.next();
    res.headers.set("X-RateLimit-Limit", String(limit));
    res.headers.set("X-RateLimit-Remaining", String(rl.remaining));
    return applySecurityHeaders(res);
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
