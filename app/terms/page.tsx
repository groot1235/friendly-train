import {planSummary} from "@/lib/plans";
import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service — Unscrib",
  description:
    "Plain-English Terms of Service covering Unscrib drafting, customer sending compliance, acceptable use, and subscription terms.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      effectiveDate="December 29, 2026"
      summary="Plain-English terms governing your use of Unscrib. By creating an account or subscribing, you agree to these terms."
    >
      <section>
        <h2>1. What Unscrib does (drafts &amp; review queue only)</h2>
        <p>
          Unscrib is a human-in-the-loop software tool that ingests CSV lead
          lists you provide, searches public web pages for verifiable context,
          generates draft cold emails paired with source URLs, and lets your
          team approve, edit, skip, export or copy approved emails.
        </p>
        <p>
          <strong>Unscrib does not send emails automatically</strong> and does
          not operate sending mailboxes, warmups, or a lead database on your
          behalf.
        </p>
      </section>

      <section>
        <h2>2. Your outreach &amp; legal compliance</h2>
        <p>
          Optional Gmail or Outlook access saves only explicitly selected approved drafts. Use your own mailbox to send manually. You must follow provider rules, including restrictions on unsolicited commercial mail and spam. Disconnect in Integrations and revoke consent with your provider. Existing drafts remain in your mailbox. Smartlead and Instantly imports are manual and may cost extra. Send strictly to lead lists that you have supplied
          and have a lawful right to contact. You are solely responsible for:
        </p>
        <ul>
          <li>
            Complying with all applicable outbound email, marketing, and data
            protection laws—including CAN-SPAM, PECR, GDPR, CASL, and local
            equivalent rules.
          </li>
          <li>
            Including accurate sender identification, physical address details
            where required, and working opt-out/unsubscribe handling in your
            sending tool.
          </li>
          <li>
            Reviewing and approving every email draft before it is pushed to a
            sending tool. Unscrib attaches source URLs to help you verify facts,
            but final review and sending responsibility remains with you.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Acceptable use</h2>
        <p>You may not use Unscrib to:</p>
        <ul>
          <li>
            Draft, queue, or facilitate illegal, deceptive, fraudulent,
            phishing, abusive, or harassing communications.
          </li>
          <li>
            Upload lead lists containing sensitive personal data (such as health,
            financial account, or government ID records) or data obtained in
            violation of law.
          </li>
          <li>
            Attempt to reverse engineer, disrupt, bypass cost/rate limits, or
            share workspace credentials beyond your plan&apos;s seat limit.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Subscription, billing &amp; cancellation</h2>
        <p>
          <strong>{planSummary()}</strong> Payments are processed by our merchant of record,{" "}
          <strong>Dodo Payments</strong>.
        </p>
        <ul>
          <li>
            Each workspace starts with 50 lifetime free approvals. Rejected and skipped drafts do not consume approvals. Only the first approval of a lead counts. Reversing approval does not restore credit. Research spending safeguards apply separately. Contact support if research stops.
          </li>
          <li>
            You may pause or cancel your subscription in Billing. Scheduled cancellation preserves paid access until the end of the paid period. When
            you pause or cancel, we never delete your workspace, campaigns,
            leads, drafts, or source URLs, and CSV export stays unlocked.
          </li>
          <li>
            Refunds are handled under our{" "}
            <Link href="/refund">Refund Policy</Link>.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Data ownership &amp; intellectual property</h2>
        <p>
          You retain ownership of the lead lists you upload and the email drafts
          you approve or edit. You grant Unscrib a limited license to process
          that data solely to operate, secure, and support the service for your
          workspace.
        </p>
      </section>

      <section>
        <h2>6. Disclaimers &amp; limitation of liability</h2>
        <p>
          Unscrib is provided “as is” without warranties of any kind, including
          implied warranties of merchantability, fitness for a particular
          purpose, or deliverability/reply-rate outcomes. To the fullest extent
          permitted by law, Unscrib&apos;s total liability arising out of or
          related to these terms is limited to the fees you paid to Unscrib in
          the 12 months preceding the claim.
        </p>
      </section>

      <section>
        <h2>7. Contact</h2>
        <p>
          Questions about these terms can be sent to{" "}
          <a href="mailto:support@unscrib.com">support@unscrib.com</a>.
        </p>
      </section>
    </LegalPage>
  );
}
