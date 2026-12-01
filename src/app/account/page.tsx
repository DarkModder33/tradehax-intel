import type { Metadata } from "next";
import { AccountView } from "@/components/account/account-view";
import { ModuleFrame } from "@/components/module-frame";

export const metadata: Metadata = { title: "Your account", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <ModuleFrame title="Your account" lede="Your plan, billing and sign-in. Cancel or change your plan online at any time.">
      <AccountView />
    </ModuleFrame>
  );
}
