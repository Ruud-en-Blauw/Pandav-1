import { getAuth } from "@/lib/betterAuth";
import { requireUser } from "@/lib/requireUser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RawSession = {
  createdAt?: Date | string;
  expiresAt?: Date | string;
  ipAddress?: string | null;
  userAgent?: string | null;
};

/** Export the signed-in user's account profile and active session metadata as JSON. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if (!auth) {
    return Response.json(
      { error: { code: "UNAUTHORIZED" } },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const rawSessions = await getAuth().api.listSessions({ headers: req.headers });
  const sessionList: RawSession[] = Array.isArray(rawSessions) ? rawSessions : [];

  const { user } = auth;
  const payload = {
    exportedAt: new Date().toISOString(),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
      image: user.image ?? null,
      createdAt: user.createdAt,
    },
    sessions: sessionList.map((s) => ({
      createdAt: s.createdAt ?? null,
      expiresAt: s.expiresAt ?? null,
      ipAddress: s.ipAddress ?? null,
      userAgent: s.userAgent ?? null,
    })),
  };

  return Response.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": 'attachment; filename="briefready-account.json"',
    },
  });
}
