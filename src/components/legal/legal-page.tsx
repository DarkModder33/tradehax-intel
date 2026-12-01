import type { ReactNode } from "react";
import Link from "next/link";
import { ModuleFrame } from "@/components/module-frame";

export const LEGAL_UPDATED = "November 30, 2026";
export const SUPPORT_EMAIL = "support@tradehaxai.tech";

export const LEGAL_LINKS = [
  ["/legal/terms/", "Terms of Service"],
  ["/legal/privacy/", "Privacy Policy"],
  ["/legal/refunds/", "Refunds & cancellation"],
  ["/legal/disclaimer/", "Not investment advice"],
] as const;

export function LegalPage({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  return (
    <ModuleFrame title={title} lede={lede}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,46rem)_14rem]">
        <article className="legal surface p-5 text-[14.5px] leading-relaxed md:p-8 [&_h2]:mt-7 [&_h2]:mb-2 [&_h2]:text-[17px] [&_h2]:font-semibold [&_h2:first-child]:mt-0 [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_a]:underline">
          <p className="!mt-0 text-[12.5px] text-muted-foreground">Last updated {LEGAL_UPDATED}</p>
          {children}
          <h2>Contact</h2>
          <p>Questions about this page: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
        </article>
        <nav aria-label="Legal" className="surface h-fit p-4 text-[13px]">
          <p className="eyebrow uppercase">Legal</p>
          <ul className="mt-2 grid gap-1.5">
            {LEGAL_LINKS.map(([href, label]) => <li key={href}><Link href={href} className="text-foreground/80 hover:text-foreground">{label}</Link></li>)}
          </ul>
        </nav>
      </div>
    </ModuleFrame>
  );
}
