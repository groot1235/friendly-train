# Unscrib release assessment

**NOT READY** for paying customers. The code has an isolated verification baseline. No production migration, deployment, paid API call, email, or real lead upload was performed.

## What changed and how to check it

| Previous failure | Implementation | Evidence |
|---|---|---|
| All-time status counted as quota and approvals could bypass limits | db/schema.ts, db/queries/review.ts, db/queries/workspaces.ts and migration 0001 use a lifetime per-lead ledger, locked workspace and verified provider cycle | Two concurrent connections, bulk failure, rollover, reapproval and historical stats in tests/database.test.ts |
| Webhook events could overwrite a newer state or grant access early | lib/dodo.ts, lib/billing-sync.ts, db/queries/billing.ts, app/api/webhooks/dodo and settings/billing use a checkout reservation, verified API state, delivery ID and revision. Admin refresh and scripts/reconcile-billing.ts recover state | Signed test events with simulated API, rejection of invalid signatures, activation before payment, duplicate delivery and legacy reconciliation |
| Intermittent workspace failure, possible raw provider errors | db/index.ts lazily validates the connection and bounds HTTP requests. db/queries/workspaces.ts retains the existing read-first, conflict-safe React request cache. Two retries with 300 and 600 ms backoff only for selected transport errors. Server reads strip query errors. App loading and error boundaries use retry | Classifier tests, actual signed-out production HTTP checks and fixture retry callback. No evidence identifies the original Neon outage. SQLSTATE 42P01 or 42703 warrants schema comparison, 28P01 or 42501 warrants role review. Correlate transient logs with Neon cold starts, DNS and Vercel timeouts before changing limits |
| Sensitive mutations open to members, switching could retain local state | lib/auth.ts, proxy.ts, settings actions, app layout and components/app/sidebar.tsx enforce admin changes, redirect missing org, hide mismatches and remount by organization | Auth helper tests, cross-workspace database tests, production signed-out access checks. Live Clerk switching and seats unverified |
| Replayed jobs, unbounded workspace costs and unsupported generated claims | src/trigger, db/queries/leads.ts, lib/research and migration 0002 reserve costs before each paid stage, deduplicate runs, pin verified IPv4 addresses through redirects, limit reads to 512 KiB and require a matching quote | Local SQL reservations and caps, mocked Tavily/OpenRouter and private-address rejection. IPv6-only sites, large pages and mismatched snippets fall back to plain copy. A quote proves text was present, not its truth or relevance. Human review remains required. Follow-ups use controlled templates. Edits retain original evidence without certifying new user assertions |
| Partial imports and uploads marked all rows successful | db/queries/campaigns.ts uses one Neon HTTP transaction, kept-only uniqueness and dropped duplicate storage. CSV validation and export preserve original row JSON, campaign context, evidence and review state. db/queries/export.ts rechecks status, prior contact and suppressions under a lock. lib/smartlead.ts requires explicit individual confirmation | Rollback, tenant, duplicate, canceled export and push reservation tests plus mocked partial provider result. Only paused or draft destinations. Up to ten individual transfers per click, ambiguous results quarantined pending review. Smartlead remains external and could change status after the check |
| Stale UI and unclear public claims | Quota snapshot in dashboard, sidebar, billing, review, campaign and research. Dashboard blues preserved. Campaign detail pages use 100 rows. App metadata, sitemap, robots, terms, pricing, privacy and refund copy updated. Existing contact form opens mail locally | Chrome fixture layout checks and production public smoke test. The campaign review client still receives its full eligible set for keyboard review. Dashboard history reflects current decisions grouped by campaign, not a full audit of reversals |
| Monitoring and scaffold lint errors | instrumentation-client.ts, sentry.*.config.ts, lib/monitoring.ts allowlist limited frames and remove messages and request data. hooks/use-mobile.ts and components/ui/carousel.tsx use external subscriptions. Only the external StageShow authoring kit is excluded from lint | Sanitization test, strict TypeScript, ESLint and build. Live error delivery unverified |

## Economics

These are planning estimates, not verified tariffs. Assume a $0.01 Tavily search and $0 for openrouter/free, or $0.01 per researched lead. Assume merchant fees of 5% plus $0.50, or $7.95 per $149 renewal. No retry, tax, refund, support, infrastructure or acquisition cost is included. Confirm actual contracted rates at [Tavily](https://www.tavily.com/pricing), [OpenRouter](https://openrouter.ai/openrouter/free) and [Dodo](https://dodopayments.com/pricing).

| Rejected | Research attempts for 1,000 approvals | Cost per approval | Research cost | Contribution after estimated payment fee | Margin before infrastructure |
|---:|---:|---:|---:|---:|---:|
| 0% | 1,000 | 1.00¢ | $10.00 | $131.05 | 88.0% |
| 25% | 1,334 | 1.33¢ | $13.34 | $127.71 | 85.7% |
| 50% | 2,000 | 2.00¢ | $20.00 | $121.05 | 81.2% |
| 75% | 4,000 | 4.00¢ | $40.00 | $101.05 | 67.8% |
| 80% | 5,000 | 5.00¢ | $50.00 | $91.05 | 61.1% |
| 90% | 10,000 | 10.00¢ | $100.00 | $41.05 | 27.6% |

The $100 safeguard permits 10,000 basic search reservations. Free model limits may intervene earlier. At 100% rejection cost per approval is undefined. Reserving $100 and charging $7.95 in fees leaves $41.05 (27.6%) before other costs if all reserved costs materialize. Trials reserve at most $3 each or 300 search attempts. A 2,000-row batch without a workspace stop would have $200 of exposure at the 10¢ stop or $400 at the 20¢ absolute cap. The current one-cent reservations stop at 10¢ and cannot reach 20¢ through new work. These safeguards bound estimates, not invoices. Many trial workspaces can multiply exposure. Maintain global vendor spending controls, monitor rejection rates, and require human review before raising defaults. Review the safeguard disclosure before selling.

## Release gates

- **P0 before charging** — reviewed hosted migration and recovery exercise, existing paid reconciliation, Clerk production roles and three-seat limit, verified Dodo sandbox lifecycle and isolated live setup, Trigger.dev worker deployment and provider price checks, authorized fictional end-to-end research and Smartlead confirmation, domain, monitored support and refund/legal sign-off.
- **P1 before public launch** — Sentry delivery and redaction, global abuse limits across trial organizations, 2,000-row staging load and function-duration tests, real Clerk dialogs across mobile and dark mode, recovery drills for checkout and ambiguous push responses.
- **P2 after pilot** — review quote coverage, measure dashboard aggregation and review payloads, automate reconciliation alerts using observed failure rates.

See [setup](ENVIRONMENT_SETUP.md), [billing](BILLING_AND_QUOTAS.md), [testing](TESTING.md) and [ordered external checks](GO_LIVE_CHECKLIST.md).
