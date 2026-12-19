import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/betterAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_AUTH_BODY_BYTES = 65_536;
let cached: ReturnType<typeof toNextJsHandler> | undefined;
function getHandler(): ReturnType<typeof toNextJsHandler> {
  cached ??= toNextJsHandler(getAuth());
  return cached;
}

export async function GET(req: Request): Promise<Response> {
  return getHandler().GET(req);
}

export async function POST(req: Request): Promise<Response> {
  if (req.body === null) {
    return getHandler().POST(req);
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
      if (totalBytes > MAX_AUTH_BODY_BYTES) {
        await reader.cancel();
        return NextResponse.json(
          { error: { code: "BAD_INPUT", message: "Request body exceeds size limit" } },
          { status: 413 }
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const boundedReq = new Request(req.url, {
    method: req.method,
    headers: req.headers,
    body: combined,
  });
  return getHandler().POST(boundedReq);
}
