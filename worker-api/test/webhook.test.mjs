import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createD1 } from "./d1-shim.mjs";
import { processEvent } from "../src/webhook.js";
import { signStripePayload, verifyStripeSignature } from "../src/stripe.js";
import { planFor } from "../src/entitlements.js";
import { subscriptionsFor, userByCustomer } from "../src/db.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const T = 1764547200;

describe("Stripe signature", () => {
  const secret = "whsec_test_fixture_only";
  const payload = JSON.stringify(fixture("checkout_completed"));
  it("accepts a valid header and rejects tampering, wrong secret and stale timestamps", async () => {
    const header = await signStripePayload(payload, secret, T);
    expect(await verifyStripeSignature(payload, header, secret, { nowSec: T + 10 })).toBe(true);
    expect(await verifyStripeSignature(payload.replace("Trader", "Hacker"), header, secret, { nowSec: T + 10 })).toBe(false);
    expect(await verifyStripeSignature(payload, header, "whsec_other", { nowSec: T + 10 })).toBe(false);
    expect(await verifyStripeSignature(payload, header, secret, { nowSec: T + 301 })).toBe(false);
    expect(await verifyStripeSignature(payload, "t=abc,v1=", secret, { nowSec: T })).toBe(false);
    expect(await verifyStripeSignature(payload, null, secret, { nowSec: T })).toBe(false);
  });
  it("accepts any of several v1 signatures (secret rotation)", async () => {
    const good = await signStripePayload(payload, secret, T);
    const header = `t=${T},v1=${"0".repeat(64)},${good.split(",")[1]}`;
    expect(await verifyStripeSignature(payload, header, secret, { nowSec: T })).toBe(true);
  });
});

describe("processEvent", () => {
  let db;
  const plan = async (nowSec) => {
    const user = await userByCustomer(db, "cus_test_1");
    return planFor(await subscriptionsFor(db, user.id), nowSec);
  };
  beforeEach(() => {
    db = createD1();
  });

  it("checkout → trial → active → cancel at period end → deleted", async () => {
    const trialingSub = fixture("sub_created_trialing").data.object;
    const fetchSubscription = vi.fn(async () => trialingSub);
    const r1 = await processEvent(db, fixture("checkout_completed"), { fetchSubscription, nowSec: T + 5 });
    expect(r1.status).toBe("processed");
    expect(fetchSubscription).toHaveBeenCalledWith("sub_test_1");
    const user = await userByCustomer(db, "cus_test_1");
    expect(user.email).toBe("trader@example.com");
    expect((await plan(T + 10)).plan).toBe("pro");
    expect((await plan(T + 10)).subscription.status).toBe("trialing");

    // subscription.created arrives after the checkout event (stamped T+1 < T+5): no regression, same user.
    await processEvent(db, fixture("sub_created_trialing"));
    const onTrialWillEnd = vi.fn(async () => {});
    await processEvent(db, fixture("trial_will_end"), { onTrialWillEnd });
    expect(onTrialWillEnd).toHaveBeenCalledOnce();

    await processEvent(db, fixture("sub_updated_active"));
    expect((await plan(T + 8 * 86400)).subscription.status).toBe("active");

    await processEvent(db, fixture("sub_updated_cancel_at_period_end"));
    const canceling = await plan(T + 11 * 86400);
    expect(canceling.plan).toBe("pro");
    expect(canceling.subscription.cancel_at_period_end).toBe(1);

    await processEvent(db, fixture("sub_deleted"));
    expect((await plan(T + 41 * 86400)).plan).toBe("free");
    const { results } = await db.prepare("SELECT COUNT(*) AS n FROM users").all();
    expect(results[0].n).toBe(1);
  });

  it("is idempotent: a redelivered event is a no-op", async () => {
    await processEvent(db, fixture("sub_created_trialing"));
    expect((await processEvent(db, fixture("sub_created_trialing"))).status).toBe("duplicate");
  });

  it("ignores an older event that arrives after a newer one", async () => {
    await processEvent(db, fixture("sub_deleted"));
    await processEvent(db, fixture("sub_updated_active"));
    expect((await plan(T + 41 * 86400)).subscription.status).toBe("canceled");
  });

  it("payment failure flags the account and past_due keeps access during retries; invoice.paid clears it", async () => {
    await processEvent(db, fixture("sub_updated_active"));
    await processEvent(db, fixture("invoice_payment_failed"));
    await processEvent(db, fixture("sub_updated_past_due"));
    const user = await userByCustomer(db, "cus_test_1");
    expect(user.payment_failed_at).toBe(T + 37 * 86400);
    expect((await plan(T + 37 * 86400 + 120)).plan).toBe("pro");
    await processEvent(db, fixture("invoice_paid"));
    expect((await userByCustomer(db, "cus_test_1")).payment_failed_at).toBeNull();
  });

  it("links checkout to the signed-in user via client_reference_id", async () => {
    await db.prepare("INSERT INTO users (id, email, session_version, created_at, updated_at) VALUES ('u-signed-in', NULL, 1, 0, 0)").run();
    const event = fixture("checkout_completed");
    event.data.object.client_reference_id = "u-signed-in";
    await processEvent(db, event, { fetchSubscription: async () => fixture("sub_created_trialing").data.object, nowSec: T });
    expect((await userByCustomer(db, "cus_test_1")).id).toBe("u-signed-in");
  });

  it("records unhandled event types without touching users", async () => {
    const result = await processEvent(db, { id: "evt_x", type: "product.updated", created: T, data: { object: {} } });
    expect(result.status).toBe("ignored");
    expect((await processEvent(db, { id: "evt_x", type: "product.updated", created: T, data: { object: {} } })).status).toBe("duplicate");
  });
});
