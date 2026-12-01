// Stripe webhook processing. Every event is applied at most once (stripe_events), and
// subscription rows only move forward in time (event_created guard in upsertSubscription).
import { eventSeen, linkCustomer, recordEvent, setPaymentFailed, upsertSubscription } from "./db.js";

const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.trial_will_end",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

export const HANDLED_EVENTS = ["checkout.session.completed", ...SUBSCRIPTION_EVENTS, "invoice.payment_failed", "invoice.paid"];

/**
 * deps: { fetchSubscription(id), fetchCustomer(id), onTrialWillEnd(user, sub), nowSec }
 * Returns { status: "processed" | "duplicate" | "ignored", ... }.
 */
export async function processEvent(db, event, deps = {}) {
  if (!event?.id || !event?.type) throw new Error("not a Stripe event");
  if (await eventSeen(db, event.id)) return { status: "duplicate" };
  const object = event.data?.object ?? {};
  const nowSec = deps.nowSec ?? Math.floor(Date.now() / 1000);
  let result = { status: "ignored" };

  if (event.type === "checkout.session.completed") {
    if (object.mode === "subscription" && object.customer) {
      const user = await linkCustomer(db, { customerId: object.customer, email: object.customer_details?.email ?? object.customer_email, userId: object.client_reference_id });
      if (object.subscription && deps.fetchSubscription) {
        // The live object is newer than any queued event, so it is stamped with "now".
        const sub = await deps.fetchSubscription(typeof object.subscription === "string" ? object.subscription : object.subscription.id);
        await upsertSubscription(db, sub, user.id, nowSec);
      } else if (object.subscription && typeof object.subscription === "object") {
        await upsertSubscription(db, object.subscription, user.id, event.created);
      }
      result = { status: "processed", userId: user.id };
    }
  } else if (SUBSCRIPTION_EVENTS.has(event.type)) {
    let email = null;
    const customerId = typeof object.customer === "string" ? object.customer : object.customer?.id;
    if (deps.fetchCustomer && customerId) email = (await deps.fetchCustomer(customerId).catch(() => null))?.email ?? null;
    const user = await linkCustomer(db, { customerId, email, userId: object.metadata?.user_id });
    const row = await upsertSubscription(db, object, user.id, event.created);
    if (event.type === "customer.subscription.trial_will_end" && deps.onTrialWillEnd) await deps.onTrialWillEnd(user, row).catch(() => null);
    result = { status: "processed", userId: user.id, subscription: row.status };
  } else if (event.type === "invoice.payment_failed") {
    if (object.customer) await setPaymentFailed(db, object.customer, event.created ?? nowSec);
    result = { status: "processed" };
  } else if (event.type === "invoice.paid") {
    if (object.customer) await setPaymentFailed(db, object.customer, null);
    result = { status: "processed" };
  }

  await recordEvent(db, event);
  return result;
}
