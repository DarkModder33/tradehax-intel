// Plan logic in one place. Pure functions: no I/O, so it is unit-tested directly.

export const PRICES = { month: { amount: 2900, lookupKey: "tradehax_pro_monthly", label: "$29/month" }, year: { amount: 24900, lookupKey: "tradehax_pro_annual", label: "$249/year" } };
export const TRIAL_DAYS = 7;
export const FREE_AI_DAILY = 5;
export const PRO_AI_DAILY = 200; // fair-use ceiling per Pro member per UTC day
/** In-browser abliterated Qwen. Counts are prompt+completion tokens per UTC day; Stripe metering plugs in here later. */
export const FREE_QWEN_DAILY_TOKENS = 25_000;
export const PRO_QWEN_DAILY_TOKENS = 250_000;

// Stripe keeps a subscription past_due while it retries a failed renewal (Smart Retries). Access
// stays on during that window; Stripe then moves it to canceled or unpaid, which ends Pro.
export const PRO_STATUSES = new Set(["trialing", "active", "past_due"]);

/** Normalize a Stripe Subscription object into the row we store. */
export function subscriptionRow(sub) {
  const item = sub?.items?.data?.[0];
  const price = item?.price ?? sub?.plan ?? null;
  // Newer API versions moved current_period_end onto the subscription item.
  const periodEnd = sub?.current_period_end ?? item?.current_period_end ?? null;
  return {
    id: sub.id,
    customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null,
    status: sub.status,
    price_id: price?.id ?? null,
    interval: price?.recurring?.interval ?? price?.interval ?? null,
    trial_end: sub.trial_end ?? null,
    current_period_end: periodEnd,
    cancel_at_period_end: sub.cancel_at_period_end || sub.cancel_at ? 1 : 0,
    cancel_at: sub.cancel_at ?? null,
    canceled_at: sub.canceled_at ?? null,
    ended_at: sub.ended_at ?? null,
  };
}

export function isProStatus(row, nowSec = Math.floor(Date.now() / 1000)) {
  if (!row || !PRO_STATUSES.has(row.status)) return false;
  if (row.ended_at && row.ended_at <= nowSec) return false;
  return true;
}

/** Best subscription for a user and the plan it grants. */
export function planFor(rows, nowSec = Math.floor(Date.now() / 1000)) {
  const pro = (rows ?? []).filter((row) => isProStatus(row, nowSec)).sort((a, b) => (b.current_period_end ?? 0) - (a.current_period_end ?? 0));
  const latest = [...(rows ?? [])].sort((a, b) => (b.updated_at ?? 0) - (a.updated_at ?? 0))[0] ?? null;
  return { plan: pro.length ? "pro" : "free", subscription: pro[0] ?? latest };
}

/** True once a user has had any trial, so a second checkout bills immediately instead of re-trialing. */
export function usedTrial(rows) {
  return (rows ?? []).some((row) => row.trial_end != null);
}

/** Public account view (no Stripe ids). */
export function accountView(user, rows, nowSec = Math.floor(Date.now() / 1000)) {
  const { plan, subscription } = planFor(rows, nowSec);
  return {
    signedIn: true,
    email: user.email ?? null,
    plan,
    status: subscription?.status ?? null,
    interval: subscription?.interval ?? null,
    trialEnd: subscription?.status === "trialing" ? subscription.trial_end : null,
    periodEnd: subscription?.current_period_end ?? null,
    cancelAtPeriodEnd: Boolean(subscription?.cancel_at_period_end),
    paymentFailed: Boolean(user.payment_failed_at) && subscription?.status === "past_due",
    hasBilling: Boolean(user.stripe_customer_id),
    trialUsed: usedTrial(rows),
  };
}

export function utcDay(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}
