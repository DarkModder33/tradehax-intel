// Optional transactional email through Resend (free: 3,000/month, 100/day). Inert until
// RESEND_API_KEY is set. Cloudflare Email Sending to arbitrary recipients needs Workers Paid.

export function emailEnabled(env) {
  return Boolean(env.RESEND_API_KEY);
}

export async function sendEmail(env, { to, subject, text, html }, fetchImpl = fetch) {
  if (!emailEnabled(env)) return false;
  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM || "TradeHax AI <login@tradehaxai.tech>", to: [to], subject, text, html }),
  });
  return response.ok;
}

const escape = (value) => String(value).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);

export function loginEmail(link) {
  const text = `Sign in to TradeHax AI:\n\n${link}\n\nThis link works once and expires in 15 minutes. If you did not ask for it, ignore this email.`;
  const html = `<p>Sign in to TradeHax AI:</p><p><a href="${escape(link)}" style="display:inline-block;padding:10px 16px;background:#e6b84a;color:#111;border-radius:8px;text-decoration:none;font-weight:600">Sign in</a></p><p style="color:#666;font-size:13px">This link works once and expires in 15 minutes. If you did not ask for it, ignore this email.</p>`;
  return { subject: "Your TradeHax AI sign-in link", text, html };
}

export function trialEndingEmail({ trialEnd, interval }) {
  const date = new Date(trialEnd * 1000).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" });
  const amount = interval === "year" ? "$249 for a year" : "$29 for the first month";
  const text = `Your TradeHax AI Pro free trial ends on ${date}. Unless you cancel before then, your card will be charged ${amount}, and Pro renews until you cancel.\n\nKeep Pro: do nothing.\nCancel (one click, no charge): https://tradehaxai.tech/account/\n\nQuestions: reply to this email.`;
  const html = `<p>Your TradeHax AI Pro free trial ends on <b>${escape(date)}</b>. Unless you cancel before then, your card will be charged <b>${escape(amount)}</b>, and Pro renews until you cancel.</p><p>Keep Pro: do nothing.<br>Cancel (one click, no charge): <a href="https://tradehaxai.tech/account/">tradehaxai.tech/account</a></p>`;
  return { subject: `Your TradeHax AI trial ends ${date}`, text, html };
}
