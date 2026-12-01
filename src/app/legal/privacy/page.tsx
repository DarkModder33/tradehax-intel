import type { Metadata } from "next";
import { LegalPage, SUPPORT_EMAIL } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Privacy Policy", description: "What TradeHax AI collects, why, who processes it (Stripe, Cloudflare, Google AdSense, GitHub Pages) and your choices." };

export default function Page() {
  return (
    <LegalPage title="Privacy Policy" lede="We collect as little as we can. Free visitors don't need an account, and we never sell personal information.">
      <h2>What we collect</h2>
      <ul>
        <li><b>Pro members:</b> your email address, a Stripe customer ID, your subscription status and dates, and sign-in records. Stored in a Cloudflare D1 database.</li>
        <li><b>Payments:</b> handled entirely by Stripe. We never receive your full card number. Stripe&apos;s privacy policy: stripe.com/privacy.</li>
        <li><b>AI Analyst:</b> your question is sent to our Cloudflare Worker and Cloudflare Workers AI to produce an answer. We don&apos;t store questions. To enforce the free daily limit we keep a one-way hash of your IP address with a counter for 2 days.</li>
        <li><b>On your device:</b> your watchlist, journal, alert rules, layout and (for Pro) a sign-in token are kept in your browser&apos;s local storage. They are not sent to us except the sign-in token, which proves your membership.</li>
        <li><b>Server logs:</b> our hosts (GitHub Pages for the website, Cloudflare for the API) keep standard request logs such as IP address and browser type for security and operations.</li>
      </ul>

      <h2>Advertising and cookies</h2>
      <p>Free visitors may see ads from Google AdSense on news articles. Google and its partners use cookies to serve and measure ads, which may be personalized based on your visits to this and other sites. You can turn off personalized ads at adssettings.google.com, and visitors in the EEA, UK and Switzerland are asked for consent through Google&apos;s certified consent message. Pro members don&apos;t see ads. We don&apos;t use other tracking or analytics cookies.</p>

      <h2>Email</h2>
      <p>We email Pro members only about their account: sign-in links, trial and billing reminders, and important changes. Stripe sends receipts and trial reminders. We don&apos;t send marketing email without your consent.</p>

      <h2>Why we use it</h2>
      <p>To provide the Service and Pro features, process payments, prevent abuse, keep the Service secure, meet legal and tax obligations, and answer you.</p>

      <h2>Sharing</h2>
      <p>We share data only with service providers that run the Service for us (Stripe, Cloudflare, GitHub, Google for ads and, if enabled, our email provider Resend), when the law requires it, or to protect rights and safety. <b>We don&apos;t sell or share personal information for cross-context behavioral advertising</b> other than the AdSense cookies described above, which you can control.</p>

      <h2>Retention</h2>
      <p>Account and billing records are kept while your subscription is active and afterwards as long as needed for tax, accounting and dispute purposes (typically up to 7 years). Hashed IP counters expire after 2 days. One-time sign-in links expire after 15 minutes.</p>

      <h2>Your rights</h2>
      <p>You can ask to access, correct, export or delete your personal information, and to opt out of sale or sharing, by emailing <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Residents of California, other US states, the EEA and the UK have these rights by law; we extend them to everyone. We won&apos;t discriminate against you for using them.</p>

      <h2>Children</h2>
      <p>The Service is not directed to children under 13, and subscriptions are for adults 18 and over.</p>

      <h2>Changes</h2>
      <p>We&apos;ll post changes here and update the date above. Material changes will be emailed to Pro members.</p>
    </LegalPage>
  );
}
