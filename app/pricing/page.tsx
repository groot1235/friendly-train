import type { Metadata } from "next";
import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { Navbar } from "@/components/marketing/navbar";
import { Footer } from "@/components/marketing/footer";
import { PricingCard } from "@/components/marketing/pricing-card";

export const metadata: Metadata = {
  title: "Pricing — Unscrib",
  description:
    "$149/month per workspace for 1,000 approved leads per billing cycle, up to 3 team seats, source-linked drafts, Smartlead push, and forever CSV export.",
};

const included = [
  "CSV upload with automatic deduplication & cleanup",
  "Web research with strict public source URL verification",
  "Plain relevance fallback when no verified source exists",
  "Split-pane review queue with J / E / K keyboard shortcuts",
  "Up to 1,000 approved leads per billing cycle",
  "Up to 3 team seats per workspace",
  "Direct Smartlead API push for approved rows only",
  "Research spending safeguards apply separately from approvals",
  "Full CSV export forever, even after pause or cancel",
];

const managedSeparately = [
  "Auto-sending or autopilot sequences",
  "Built-in lead database or contact scraping",
  "Email warmup, domain buying, or inbox provisioning",
  "LinkedIn outreach or multi-channel DMs",
  "Unified reply inbox",
  "CRM sync (HubSpot / Salesforce)",
  "Sequence A/B test builder",
];

export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main className="flex-1">
        <section className="border-b border-border bg-[#F7F8FA] py-14 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              $149/month per workspace
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
              Unscrib is built specifically for CSV → research → human review →
              Smartlead. Start with 50 lifetime free approvals per workspace before entering a card.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <PricingCard />

          <div className="mt-16 grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-6 sm:p-7">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                What&apos;s included
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Everything needed to verify drafts fast and ship only clean,
                source-backed rows to your sending tool.
              </p>
              <ul className="mt-5 space-y-3">
                {included.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-foreground"
                  >
                    <Check
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-emerald-700"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-[#F7F8FA] p-6 sm:p-7">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                What you manage separately
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                We stay focused on review quality. Keep using your existing
                Smartlead or Instantly mailboxes and lead lists.
              </p>
              <ul className="mt-5 space-y-3">
                {managedSeparately.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-muted-foreground"
                  >
                    <Minus
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground/70"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-10 rounded-xl border border-border bg-card p-6 text-center sm:p-7">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Full refund within the first 7 days if no campaign has been
              pushed. Pause or schedule cancellation in Billing with zero data
              deletion. Read our{" "}
              <Link
                href="/refund"
                className="font-medium text-foreground underline underline-offset-4"
              >
                Refund Policy
              </Link>{" "}
              or{" "}
              <Link
                href="/terms"
                className="font-medium text-foreground underline underline-offset-4"
              >
                Terms of Service
              </Link>
              .
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
