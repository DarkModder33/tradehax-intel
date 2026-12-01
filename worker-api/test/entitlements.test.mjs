import { describe, expect, it } from "vitest";
import { accountView, isProStatus, planFor, subscriptionRow, usedTrial } from "../src/entitlements.js";
import { signToken, verifyToken, sessionPayload } from "../src/session.js";
import trialing from "./fixtures/sub_created_trialing.json" with { type: "json" };
import deleted from "./fixtures/sub_deleted.json" with { type: "json" };

const NOW = 1764547200 + 3600;

describe("entitlements", () => {
  it("normalizes a Stripe subscription (period end on the item in newer API versions)", () => {
    const row = subscriptionRow(trialing.data.object);
    expect(row).toMatchObject({ id: "sub_test_1", customer_id: "cus_test_1", status: "trialing", interval: "month", price_id: "price_month", cancel_at_period_end: 0 });
    expect(row.current_period_end).toBe(1764547200 + 7 * 86400);
  });

  it.each([
    ["trialing", true],
    ["active", true],
    ["past_due", true],
    ["canceled", false],
    ["unpaid", false],
    ["incomplete", false],
    ["incomplete_expired", false],
    ["paused", false],
  ])("status %s → pro %s", (status, pro) => {
    expect(isProStatus({ status }, NOW)).toBe(pro);
  });

  it("an ended subscription is never Pro even if the status lags", () => {
    expect(isProStatus({ status: "active", ended_at: NOW - 1 }, NOW)).toBe(false);
  });

  it("cancel at period end keeps Pro until Stripe ends it", () => {
    expect(planFor([{ status: "active", cancel_at_period_end: 1, current_period_end: NOW + 86400 }], NOW).plan).toBe("pro");
  });

  it("picks the Pro row when a user has an old canceled and a new active subscription", () => {
    const rows = [subscriptionRow(deleted.data.object), { ...subscriptionRow(trialing.data.object), id: "sub_2", status: "active" }];
    const { plan, subscription } = planFor(rows, NOW);
    expect(plan).toBe("pro");
    expect(subscription.id).toBe("sub_2");
  });

  it("free when there are no subscriptions", () => {
    expect(planFor([], NOW)).toEqual({ plan: "free", subscription: null });
  });

  it("remembers a used trial so the next checkout bills immediately", () => {
    expect(usedTrial([subscriptionRow(trialing.data.object)])).toBe(true);
    expect(usedTrial([])).toBe(false);
  });

  it("account view exposes the trial end and hides Stripe ids", () => {
    const view = accountView({ id: "u1", email: "a@b.co", stripe_customer_id: "cus_1" }, [{ ...subscriptionRow(trialing.data.object), updated_at: 1 }], NOW);
    expect(view).toMatchObject({ plan: "pro", status: "trialing", trialEnd: 1764547200 + 7 * 86400, hasBilling: true, cancelAtPeriodEnd: false });
    expect(JSON.stringify(view)).not.toContain("cus_");
    expect(JSON.stringify(view)).not.toContain("sub_");
  });
});

describe("session tokens", () => {
  const secret = "test-secret-not-real";
  it("round-trips and rejects tampering, the wrong secret and expiry", async () => {
    const token = await signToken(sessionPayload({ id: "u1", session_version: 2 }, NOW), secret);
    expect(await verifyToken(token, secret, NOW + 10)).toMatchObject({ sub: "u1", sv: 2 });
    expect(await verifyToken(token, "other-secret", NOW)).toBeNull();
    const [h, , s] = token.split(".");
    const forged = `${h}.${Buffer.from(JSON.stringify({ sub: "admin", sv: 2, exp: NOW + 999 })).toString("base64url")}.${s}`;
    expect(await verifyToken(forged, secret, NOW)).toBeNull();
    expect(await verifyToken(token, secret, NOW + 31 * 86400)).toBeNull();
    expect(await verifyToken("not.a.token", secret, NOW)).toBeNull();
  });
});
