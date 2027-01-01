import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Refund Policy — Unscrib",
  description:
    "Full refund within the first 7 days if no campaign has been pushed; pro-rata refund after that; pause or cancel anytime with zero data deletion.",
};

export default function RefundPage() {
  return (
    <LegalPage
      title="Refund Policy"
      effectiveDate="December 29, 2026"
      summary="Full refund within the first 7 days if no campaign has been pushed; pro-rata refund after that; pause or cancel anytime in Billing with zero data deletion."
    >
      <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 text-emerald-950">
        <p className="text-sm leading-relaxed">
          <strong className="text-emerald-950">Summary:</strong> Full refund
          within the first <strong>7 days</strong> if no campaign has been
          pushed; <strong>pro-rata refund</strong> after that; pause or cancel
          anytime in <strong>1 click</strong> with{" "}
          <strong>zero data deletion</strong>.
        </p>
      </section>

      <section>
        <h2>1. First 7 days — full refund</h2>
        <p>
          If you subscribe to a paid monthly plan and decide Unscrib isn&apos;t
          a fit within the first 7 calendar days of your initial charge—and no
          campaign has been pushed to Smartlead—you are eligible for a{" "}
          <strong>100% full refund</strong>.
        </p>
      </section>

      <section>
        <h2>2. After 7 days — pro-rata refund</h2>
        <p>
          If you cancel after the first 7 days (or after pushing a campaign),
          you are eligible for a <strong>pro-rata refund</strong> for the unused
          portion of your current billing period.
        </p>
      </section>

      <section>
        <h2>3. Pause or cancel anytime in Billing</h2>
        <p>
          Workspace administrators can pause or schedule cancellation in Billing
          without emailing support or completing an exit call. When you pause or
          cancel:
        </p>
        <ul>
          <li>
            Your workspace, campaigns, leads, drafts, and verified source URLs
            are <strong>never deleted</strong>.
          </li>
          <li>
            CSV export remains <strong>unlocked forever</strong>.
          </li>
          <li>
            Scheduled cancellation keeps paid access until the end of your cycle. Pausing stops new research and new approvals.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. How to request a refund</h2>
        <p>
          Send an email to{" "}
          <a href="mailto:support@unscrib.com">support@unscrib.com</a> from your
          account email address with your workspace name or receipt ID. Pausing or canceling does not issue a refund automatically. Support reviews refund requests. Approved refunds are processed back to your original payment method through Dodo
          Payments (typically appearing within 5–10 business days depending on
          your bank or card issuer).
        </p>
      </section>
    </LegalPage>
  );
}
