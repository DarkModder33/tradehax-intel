// Shared by both Workers: turn a bearer token into { user, plan, account }.
import { accountView } from "./entitlements.js";
import { subscriptionsFor, userById } from "./db.js";
import { bearer, verifyToken } from "./session.js";

export async function authenticate(request, env, nowSec = Math.floor(Date.now() / 1000)) {
  const token = bearer(request);
  if (!token || !env.SESSION_SECRET || !env.DB) return null;
  const payload = await verifyToken(token, env.SESSION_SECRET, nowSec);
  if (!payload) return null;
  const user = await userById(env.DB, payload.sub);
  if (!user || (user.session_version ?? 1) !== (payload.sv ?? 1)) return null;
  const rows = await subscriptionsFor(env.DB, user.id);
  const account = accountView(user, rows, nowSec);
  return { user, payload, rows, account, plan: account.plan };
}
