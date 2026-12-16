import { describe, expect, it } from "vitest";
import { servicesReferralHref } from "./referrals";

describe("TradeHax services referrals", () => {
  it("sends visitors to the contact form with source and placement attribution", () => {
    const url = new URL(servicesReferralHref("home-hero"));

    expect(url.origin).toBe("https://tradehax.net");
    expect(url.pathname).toBe("/contact/");
    expect(url.searchParams.get("utm_source")).toBe("tradehaxai.tech");
    expect(url.searchParams.get("utm_medium")).toBe("referral");
    expect(url.searchParams.get("utm_campaign")).toBe("services_crosslink");
    expect(url.searchParams.get("utm_content")).toBe("home-hero");
  });
});
