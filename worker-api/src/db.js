// D1 access for users, subscriptions, processed Stripe events and one-time login tokens.
import { subscriptionRow } from "./entitlements.js";

const now = () => Math.floor(Date.now() / 1000);
const normEmail = (email) => (typeof email === "string" && email.includes("@") ? email.trim().toLowerCase() : null);

export async function userById(db, id) {
  return id ? db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first() : null;
}

export async function userByCustomer(db, customerId) {
  return customerId ? db.prepare("SELECT * FROM users WHERE stripe_customer_id = ?").bind(customerId).first() : null;
}

export async function userByEmail(db, email) {
  const clean = normEmail(email);
  return clean ? db.prepare("SELECT * FROM users WHERE email = ?").bind(clean).first() : null;
}

export async function subscriptionsFor(db, userId) {
  const { results } = await db.prepare("SELECT * FROM subscriptions WHERE user_id = ?").bind(userId).all();
  return results ?? [];
}

/**
 * Find or create the user for a Stripe customer. Order: existing customer link, the signed-in
 * user who started checkout (client_reference_id), the same email, then a new user. A race between
 * two webhooks for one new customer hits the UNIQUE index and falls back to a re-read.
 */
export async function linkCustomer(db, { customerId, email, userId }) {
  const clean = normEmail(email);
  const ts = now();
  const existing = await userByCustomer(db, customerId);
  if (existing) {
    if (clean && !existing.email) await db.prepare("UPDATE users SET email = ?, updated_at = ? WHERE id = ? AND email IS NULL").bind(clean, ts, existing.id).run().catch(() => null);
    return (await userById(db, existing.id)) ?? existing;
  }
  const candidate = (userId && (await userById(db, userId))) || (clean && (await userByEmail(db, clean))) || null;
  if (candidate && (!candidate.stripe_customer_id || !customerId)) {
    if (customerId) await db.prepare("UPDATE users SET stripe_customer_id = ?, email = COALESCE(email, ?), updated_at = ? WHERE id = ?").bind(customerId, clean, ts, candidate.id).run();
    return userById(db, candidate.id);
  }
  const id = crypto.randomUUID();
  try {
    await db.prepare("INSERT INTO users (id, email, stripe_customer_id, session_version, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)").bind(id, candidate ? null : clean, customerId ?? null, ts, ts).run();
  } catch (error) {
    const raced = (await userByCustomer(db, customerId)) || (clean && (await userByEmail(db, clean)));
    if (raced) return raced;
    throw error;
  }
  return userById(db, id);
}

/** Upsert a Stripe subscription. Older events never overwrite newer state. */
export async function upsertSubscription(db, sub, userId, eventCreated) {
  const row = subscriptionRow(sub);
  await db
    .prepare(
      `INSERT INTO subscriptions (id, user_id, customer_id, status, price_id, interval, trial_end, current_period_end, cancel_at_period_end, cancel_at, canceled_at, ended_at, event_created, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, customer_id = excluded.customer_id, status = excluded.status, price_id = excluded.price_id,
         interval = excluded.interval, trial_end = excluded.trial_end, current_period_end = excluded.current_period_end,
         cancel_at_period_end = excluded.cancel_at_period_end, cancel_at = excluded.cancel_at, canceled_at = excluded.canceled_at,
         ended_at = excluded.ended_at, event_created = excluded.event_created, updated_at = excluded.updated_at
       WHERE excluded.event_created >= subscriptions.event_created`,
    )
    .bind(row.id, userId, row.customer_id, row.status, row.price_id, row.interval, row.trial_end, row.current_period_end, row.cancel_at_period_end, row.cancel_at, row.canceled_at, row.ended_at, eventCreated ?? 0, now())
    .run();
  return row;
}

export async function eventSeen(db, id) {
  return Boolean(await db.prepare("SELECT id FROM stripe_events WHERE id = ?").bind(id).first());
}

export async function recordEvent(db, event) {
  await db.prepare("INSERT OR IGNORE INTO stripe_events (id, type, created, processed_at) VALUES (?, ?, ?, ?)").bind(event.id, event.type, event.created ?? 0, now()).run();
}

export async function setPaymentFailed(db, customerId, at) {
  await db.prepare("UPDATE users SET payment_failed_at = ?, updated_at = ? WHERE stripe_customer_id = ?").bind(at, now(), customerId).run();
}

export async function bumpSessionVersion(db, userId) {
  await db.prepare("UPDATE users SET session_version = session_version + 1, updated_at = ? WHERE id = ?").bind(now(), userId).run();
}

export async function setPasswordHash(db, userId, passwordHash) {
  await db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").bind(passwordHash, now(), userId).run();
}

export async function storeLoginToken(db, { hash, userId, purpose, ttlSec }) {
  const ts = now();
  await db.prepare("INSERT INTO login_tokens (hash, user_id, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?)").bind(hash, userId, purpose, ts + ttlSec, ts).run();
  // Housekeeping: drop expired tokens.
  await db.prepare("DELETE FROM login_tokens WHERE expires_at < ?").bind(ts - 86400).run();
}

export async function recentLoginTokens(db, userId, sinceSec) {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM login_tokens WHERE user_id = ? AND created_at >= ?").bind(userId, sinceSec).first();
  return Number(row?.n ?? 0);
}

/** Single use: only the first redeem within the expiry wins. */
export async function redeemLoginToken(db, hash) {
  const ts = now();
  const result = await db.prepare("UPDATE login_tokens SET used_at = ? WHERE hash = ? AND used_at IS NULL AND expires_at > ?").bind(ts, hash, ts).run();
  if (!result?.meta?.changes) return null;
  const row = await db.prepare("SELECT user_id FROM login_tokens WHERE hash = ?").bind(hash).first();
  return row ? userById(db, row.user_id) : null;
}
