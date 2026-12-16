export type ServicesReferralPlacement = "home-hero" | "site-footer" | "company-menu";

export function servicesReferralHref(placement: ServicesReferralPlacement): string {
  const url = new URL("https://tradehax.net/contact/");
  url.searchParams.set("utm_source", "tradehaxai.tech");
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", "services_crosslink");
  url.searchParams.set("utm_content", placement);
  return url.toString();
}
