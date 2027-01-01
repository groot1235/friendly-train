import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy — Unscrib",
  description:
    "Plain-English Privacy Policy explaining what data Unscrib stores, our subprocessors, how we never sell data, and your export/deletion rights.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      effectiveDate="December 29, 2026"
      summary="We keep data collection minimal, never sell your lead lists, and let you export your workspace data forever."
    >
      <section>
        <h2>1. Data we store</h2>
        <p>When you use Unscrib, we store only what is needed to run your queue:</p>
        <ul>
          <li>
            <strong>Account &amp; team information:</strong> your account email
            address, organization/workspace membership (up to 3 seats), and
            billing status.
          </li>
          <li>
            <strong>Uploaded CSV lead rows:</strong> contact and company fields
            you upload into campaigns (such as name, email, role, company, and
            domain).
          </li>
          <li>
            <strong>Generated drafts &amp; source URLs:</strong> research
            snippets, verified public source URLs, email drafts, review status
            (approved, edited, skipped), and per-lead API usage costs.
          </li>
          <li>
            <strong>Integration credentials (if connected):</strong>
            Legacy Smartlead keys are encrypted until disconnected. Direct campaign enrollment is disabled.</li>
        </ul>
      </section>

      <section>
        <h2>2. How we use data (and what we never do)</h2>
        <p>
          We use your data only to authenticate your team, research public web
          pages for your uploaded leads, generate reviewable drafts, save selected emails to your authorized mailbox, process billing, and respond to support
          requests.
        </p>
        <p>
          <strong>We never sell your data</strong>, rent your lead lists, share
          your prospects with other customers, or use your uploaded CSV lists to
          build a shared database.
        </p>
      </section>

      <section>
        <h2>3. Third-party processors</h2>
        <p>
          To run Unscrib reliably, we share only the minimum required data with
          these infrastructure and API providers:
        </p>
        <ul>
          <li>
            <strong>Clerk</strong> — authentication and organization/seat
            management.
          </li>
          <li>
            <strong>Neon</strong> — managed Postgres database hosting your
            campaigns, leads, drafts, and source URLs.
          </li>
          <li>
            <strong>Trigger.dev</strong> — background job orchestration for
            per-lead research and draft generation.
          </li>
          <li>
            <strong>Tavily</strong> receives company names or website domains for public web searches. When a source is verified, <strong>OpenRouter</strong> routes the prospect’s first name, job title, company name, offer, target audience, tone notes and source excerpt to a downstream model provider to select evidence and a writing style for the draft. The free router can select different providers for different requests. Their data handling and retention policies can vary.
          </li>
          <li>Vercel hosts the application. Sentry receives limited error diagnostics when enabled. Smartlead and Instantly receive no automatic transfers. When you import a CSV yourself, you control which fields you share.</li>
          <li>With separate consent, Google or Microsoft receives the recipient, subject and body of each selected draft. We use account identity and encrypted offline credentials to show your connection and save drafts. Gmail Compose also permits sending. Microsoft Mail.ReadWrite permits reading and changing mail. We never send or read your inbox. We never use mailbox data for research, enrichment or model training.</li>
          <li>Disconnect in Integrations to remove credentials and stop future saves. Revoke access in your provider account as well. Drafts already created remain there. We retain operation identifiers, encrypted subjects and outcomes with your campaign to prevent duplicates. Our use and transfer of Google data adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including Limited Use requirements.</li>
          <li>
            <strong>Dodo Payments</strong> — subscription billing, invoicing,
            and tax handling as our merchant of record.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Data retention, export &amp; deletion rights</h2>
        <p>
          If you pause or cancel your subscription, we do{" "}
          <strong>not</strong> automatically delete your workspace, campaigns,
          leads, drafts, or source URLs. Your CSV export stays unlocked forever
          so you can download your records anytime.
        </p>
        <p>
          You may request a full copy or permanent deletion of your account and
          workspace data at any time by emailing{" "}
          <a href="mailto:support@unscrib.com">support@unscrib.com</a>. We will
          confirm and complete deletion requests within 30 days, except where
          limited billing records must be retained by law.
        </p>
      </section>

      <section>
        <h2>5. Security</h2>
        <p>
          All traffic is encrypted in transit over HTTPS. Customer Smartlead API
          keys are encrypted at rest using a server-side encryption key, and
          access to workspace data is strictly scoped to authenticated members
          of your organization.
        </p>
      </section>

      <section>
        <h2>6. Contact</h2>
        <p>
          For privacy questions or data requests, email{" "}
          <a href="mailto:support@unscrib.com">support@unscrib.com</a>.
        </p>
      </section>
    </LegalPage>
  );
}
