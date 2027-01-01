# Verification

Install with npm ci and use a compatible Node version supporting node:test --test-force-exit. This run used Node 26 on Windows with Chrome installed. No test needs a customer workspace or paid credentials. The Next build and public smoke test use configured Clerk app settings, but no authenticated session.

| Command | Scope |
|---|---|
| npx --no-install tsc --noEmit | Strict TypeScript, including tests |
| npm run lint | Next.js ESLint, excluding third-party authoring skill examples |
| npm test | Node test runner with tsx. Embedded PostgreSQL in a fresh OS temp folder, two connections, real migrations and a simulated Neon HTTP batch transport. No connection to the configured Neon database |
| npm run build | Production Next build with Cache Components, generated public metadata, routes and Sentry configuration |
| npm run test:browser | Run after build. Chrome renders actual React components with built CSS. A local esbuild adapter stubs providers, auth, data, navigation and actions. Server page functions use fixture results synchronously. No live account is used |
| npm run test:public | Starts the built application on a temporary localhost port, disables database access in the server process, blocks external browser requests, checks five public pages, sitemap, robots, icon, protected dashboard and unauthorized CSV response |

The unit/integration run reports 16 passes including the parent database suite. It exercises invalid and signed Dodo payloads with simulated current provider state, replay, legacy usage assignment, rejection and reapproval, bulk rollback, concurrency at the limit, half-open expiry, campaign isolation, import rollback, suppressed and duplicate rows, export after cancellation, proof preservation, research reservations, address filtering, mocked Tavily and OpenRouter free routing, rate-limit fallback, zero-cost draft accounting and partial uploads, credential encryption and safe error reporting. PostgreSQL shuts down and temp cleanup is awaited in the test hook. On Windows the embedded server can leave the test worker waiting after teardown, so the runner exits after test completion. A synchronous exit notice from the embedded package is possible.

Chrome fixtures use fictional data for dashboard, new campaign, detail, empty review, export, exclusions, integration settings, team, billing and organization selector at 1600×765, 1440×900, 1280×720, 1024×768, 768×1024, 390×844, 375×812 and 360×800 in light and dark modes. Assertions cover the fictional campaign preview, populated dashboard filters and tabs, field correction, CSV mapping and back navigation, billing dialog dismissal, theme selection, body width, rendered content, empty review copy and the retry click callback. They do not verify authenticated navigation, provider widgets, server retry recovery or every visual interaction.

Use the default next start binding or -H localhost. Explicit -H 127.0.0.1 produced repeated same-path requests in the local production proxy with Clerk active. Default binding and localhost succeeded. If reproducing, use a bounded request timeout and stop immediately on repeated requests. Verify the actual deployed domain before releasing.

## Staging acceptance, separate authorization required for external spend and pushes

1. Confirm schema baseline and migration journal, restore point and matching branch credentials. Reconcile existing paid usage as in BILLING_AND_QUOTAS.md. Use two staging organizations and admin/member sessions. Test switching, the fourth-seat refusal, cross-tenant route IDs and denial of sensitive mutations.
2. Import fictional UTF-8 data with duplicate, invalid, suppressed and previously contacted rows. Check counts and original row export. Exercise 2,000 and 2,001 rows, the 1 MiB file cutoff, the 3 MiB parsed cutoff and spreadsheet formula escaping. Use the existing UI test campaign only when available and authorized.
3. Confirm job fan-out, no repeated provider calls on replay, exact source text, plain fallback, failed-stage retry, 10¢ stop, workspace spending stop and ability to export after a billing lock. Inspect prospect data retention in Trigger.dev run logs and outputs.
4. Use Dodo test mode to run initial payment, failed renewal, recovery, cancellation, pause/resume and dispute/refund transitions. Verify service period timestamps, webhook deliveries, missing-webhook refresh and equal usage after replay. Confirm seats and customer portal isolation. No live charge is needed for these checks.
5. For Smartlead, use a dedicated draft campaign with sending disabled. Recheck credentials, paused status, suppression flags, API response schema and duplicate submissions. Verify an unconfirmed result stays reserved until manually reconciled. Never activate the campaign.
6. Test DB outage and retry recovery, signed-out and authenticated browser sessions, keyboard review, malformed provider responses, monitor delivery, data redaction, contact mailbox, canonical links and HTTPS. Capture only sanitized results.

## Production QA change inventory

- Public copy and billing links — app/{page,pricing/page,terms/page,privacy/page,refund/page}.tsx and components/marketing/{faq-accordion,pricing-card}.tsx.
- Workspace onboarding and layout — components/dashboard/{dashboard-empty-state,dashboard-workspace,campaigns-table}.tsx, components/campaigns/new-campaign-wizard.tsx, public/unscrib-sample.csv, lib/validators/campaigns.ts, app/(app)/campaigns/[id]/page.tsx and components/ui/{dialog,alert-dialog}.tsx.
- Settings — app/(app)/settings/{team,integrations}/page.tsx, components/app/team-profile.tsx, components/integrations/smartlead-settings.tsx and components/billing/billing-panel.tsx.
- Research and tests — src/trigger/research.ts, tests/{application,database,research-job}.test.ts and tests/browser.mjs. The job fixture runs the handler with mocked Trigger.dev batching, reservations and write retries. An unavailable search now uses the same plain draft path as an empty search. Provider outages may therefore increase the no-source rate.
- Configuration and QA — ENVIRONMENT_SETUP.md and TESTING.md.

Verify the Members default and seat count against the hosted Clerk widget. The browser suite substitutes a fixture for Clerk. Confirm a fourth member is rejected server-side, including pending invitations, and verify that the signed-in pricing link opens Billing. Check keyboard focus and screen reader announcements with real widgets. Exercise Dodo test-mode pause, resume and period-end cancellation and document how support will process refunds. Confirm the support mailbox works. Never use a production workspace for these tests.
