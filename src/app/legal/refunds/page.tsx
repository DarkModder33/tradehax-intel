import type { Metadata } from "next";
import Link from "next/link";
import { TRIAL_DAYS } from "@/lib/account/plans";
import { LegalPage, SUPPORT_EMAIL } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Refund and cancellation policy", description: "How to cancel TradeHax AI Pro online, what happens to the free trial, and when you can get a refund." };

export default function Page() {
  return (
    <LegalPage title="Refund & cancellation policy" lede="Cancel online in one click. Cancel during the trial and you pay nothing.">
      <h2>Cancel anytime, online</h2>
      <ul>
        <li>Go to <Link href="/account/">your account</Link> → <b>Manage billing or cancel</b> → <b>Cancel</b>. It opens Stripe&apos;s secure billing portal and takes about ten seconds.</li>
        <li>Not signed in? Use the <b>Manage subscription</b> link in any TradeHax receipt from Stripe, or email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and we will cancel for you.</li>
        <li>You keep Pro until the end of the trial or the period you already paid for. Nothing further is charged.</li>
      </ul>

      <h2>Free trial</h2>
      <p>Pro starts with a {TRIAL_DAYS}-day free trial. If you cancel at any point during the trial, you are never charged. If you don&apos;t cancel, the plan price ($29/month or $249/year) is charged when the trial ends, and the date is shown at checkout and on your account page. Stripe sends a reminder email before the trial ends.</p>

      <h2>Refunds</h2>
      <ul>
        <li><b>Forgot to cancel?</b> If you&apos;re charged for a renewal (including the first charge after the trial) and email us within <b>7 days</b> of that charge, we refund it in full and cancel the subscription. This courtesy refund is available once per customer every 12 months.</li>
        <li><b>Annual plans</b>: within 14 days of an annual charge, you can ask for a full refund; after that, cancellation stops the next renewal and no partial refund is given.</li>
        <li><b>Service problems</b>: if an outage on our side keeps you from using Pro for more than 3 days in a billing period, ask and we&apos;ll credit or refund that period.</li>
        <li>Otherwise, payments are not refundable for partial periods. Where the law gives you more rights, those rights apply.</li>
      </ul>
      <p>Refunds go back to the original card through Stripe and usually appear within 5–10 business days.</p>

      <h2>How to ask</h2>
      <p>Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the address on your subscription with &quot;Refund&quot; in the subject. Please contact us before disputing a charge with your bank; we answer billing emails first.</p>
    </LegalPage>
  );
}
