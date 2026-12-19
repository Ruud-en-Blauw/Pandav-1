import "server-only";
import { getAuth } from "@/lib/betterAuth";

/** Return `{ user, session }` for an authenticated request, or `null`. */
export async function requireUser(req: Request) {
  const result = await getAuth().api.getSession({ headers: req.headers });
  if (!result?.user || !result?.session) return null;
  return { user: result.user, session: result.session };
}
