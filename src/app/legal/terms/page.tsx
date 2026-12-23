import type { Metadata } from "next";
import Link from "next/link";
import { TRIAL_DAYS } from "@/lib/account/plans";
import { LegalPage, SUPPORT_EMAIL } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Terms of Service", description: "The terms for using TradeHax AI and the TradeHax AI Pro subscription, including the free trial, automatic renewal and cancellation." };

export default function Page() {
  return (
    <LegalPage title="Terms of Service" lede="The rules for using TradeHax AI and for the Pro subscription. Plain English, no surprises.">
      <h2>1. Who we are and what this covers</h2>
      <p>TradeHax AI (&quot;TradeHax&quot;, &quot;we&quot;, &quot;us&quot;) runs the website tradehaxai.tech, its AI Analyst, alerts and related services (the &quot;Service&quot;). By using the Service you agree to these Terms. If you don&apos;t agree, don&apos;t use the Service.</p>

      <h2>2. Not investment advice</h2>
      <p>The Service gives information and educational tools about public market data. <b>Nothing on the Service is investment, financial, legal or tax advice, or a recommendation to buy, sell or hold any security or derivative.</b> We are not a registered investment adviser, broker-dealer or financial planner. Scores, ratings, AI answers and simulations are rule-based or machine-generated descriptions of data and can be wrong. Trading, especially options, carries a high risk of loss. You are solely responsible for your decisions. See the full <Link href="/legal/disclaimer/">investment disclaimer</Link>.</p>

      <h2>3. Data</h2>
      <p>Market data comes from third parties and public filings, is usually delayed (quotes and the options tape about 15 minutes), and may be incomplete or inaccurate. Each panel shows its source and timestamp. We don&apos;t guarantee the accuracy, completeness or availability of any data.</p>

      <h2>4. Eligibility and accounts</h2>
      <p>You must be at least 18 to buy a subscription. The free plan needs no account. When you subscribe, we create an account linked to the email you give Stripe. Keep your sign-in links private; you are responsible for activity on your account.</p>

      <h2>5. Pro subscription, free trial and automatic renewal</h2>
      <ul>
        <li><b>Price.</b> Pro costs $29 per month or $249 per year (US dollars), plus any applicable taxes. The price and billing period are shown before you confirm checkout.</li>
        <li><b>Free trial.</b> New Pro members get a {TRIAL_DAYS}-day free trial. A payment card is required to start it. <b>Unless you cancel before the trial ends, your card is automatically charged the plan price when the trial ends</b>, and the trial converts into a paid subscription. One trial per person.</li>
        <li><b>Automatic renewal.</b> After the trial, your subscription renews automatically at the end of each billing period (monthly or yearly) and your card is charged the then-current price until you cancel.</li>
        <li><b>Reminder.</b> Before your trial ends we (through Stripe) send a reminder with a cancel link. Your account page always shows the trial end date and the next charge.</li>
        <li><b>Payments</b> are processed by Stripe. We never see or store your full card number.</li>
        <li><b>Price changes.</b> We will email you at least 30 days before any price change takes effect on your subscription, and you can cancel before it does.</li>
        <li><b>Failed payments.</b> If a renewal payment fails, Stripe retries it for a limited time. Pro stays on during the retries; if payment isn&apos;t completed the subscription ends.</li>
      </ul>

      <h2>6. Cancellation</h2>
      <p>You can cancel at any time online, without calling or emailing anyone: go to <Link href="/account/">your account</Link> and choose Manage billing → Cancel. Cancellation takes effect at the end of your current trial or billing period, and you keep Pro until then. If you cancel during the free trial, you are not charged. Refunds are covered by the <Link href="/legal/refunds/">Refund &amp; cancellation policy</Link>.</p>

      <h2>7. Acceptable use</h2>
      <ul>
        <li>Don&apos;t scrape, bulk-download, resell or redistribute the Service or its data, or use it to build a competing product.</li>
        <li>Don&apos;t share your account or sign-in links, bypass plan limits or rate limits, or interfere with the Service&apos;s security or operation.</li>
        <li>Don&apos;t use the Service for anything unlawful, including market manipulation.</li>
      </ul>
      <p>We may suspend or end access for violations. If we end a paid subscription without cause, we refund the unused part of the period.</p>

      <h2>8. Ownership</h2>
      <p>The Service, its software, design, brand and original content belong to TradeHax or its licensors. Third-party data remains the property of its providers. You may share links to our articles and short quotes with attribution.</p>

      <h2>9. Changes to the Service and these Terms</h2>
      <p>We may change features or these Terms. If a change materially affects paid subscribers we will email them before it takes effect. Continuing to use the Service after a change means you accept it.</p>

      <h2>10. Disclaimers</h2>
      <p>THE SERVICE IS PROVIDED &quot;AS IS&quot; AND &quot;AS AVAILABLE&quot;, WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY AND NON-INFRINGEMENT, TO THE FULLEST EXTENT THE LAW ALLOWS.</p>

      <h2>11. Limitation of liability</h2>
      <p>TO THE FULLEST EXTENT THE LAW ALLOWS, TRADEHAX IS NOT LIABLE FOR ANY TRADING OR INVESTMENT LOSSES, OR FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE DAMAGES. OUR TOTAL LIABILITY FOR ANY CLAIM IS LIMITED TO THE AMOUNT YOU PAID US IN THE 12 MONTHS BEFORE THE CLAIM. Some places don&apos;t allow these limits, so they may not apply to you.</p>

      <h2>12. Disputes</h2>
      <p>Please contact us first at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>; most issues, including billing, can be fixed quickly. These Terms are governed by the laws of the United States and the state in which TradeHax is based, without regard to conflict-of-law rules, and nothing here limits rights you have under consumer protection laws where you live.</p>
    </LegalPage>
  );
}
