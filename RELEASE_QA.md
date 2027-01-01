# Unscrib release review

**Hold public paid launch.** This is an offline implementation and acceptance guide. No deployment, account changes, external drafts, payments or sender uploads were performed. Use this guide for the optional destinations and pricing changes in place of older direct-push instructions.

## What changed

The starting diff already contained candidate ranking, visible sentence matching, constrained OpenRouter selection, a theme cookie, research progress and browser fixtures. Remaining problems included category-based pitch substitution, first-person release notes being rejected, session counters doubling as job identity, an unrecoverable researching flag, a dark loading screen for light users and fixed paid quota logic.

Research now claims a campaign run under database locks. Eligible rows become pending with that run ID before dispatch. Worker fan-out uses groups of 100, three attempts, concurrency 5 for leads and run/lead idempotency keys. A reservation precedes search and drafting. The worker checks up to five candidates from one search, pins public IPv4 resolution per hop and ranks the matching sentences on the final URLs. It retries the draft write in memory. A crash after reservation cannot automatically restart the same search in that run. A deliberate later retry can consume another search reservation. The one-cent estimate blocks new searches that would reach 10 cents. The 20-cent ceiling and separate workspace budgets remain in SQL. Verify actual Tavily cost before launch.

Campaign snapshots include the run ID. Browser markers assist notifications only. The visible page refreshes about every four seconds until completion or two minutes without progress. Check progress can be repeated. After ten minutes without a database heartbeat, reload and use Resume research after checking Trigger runs. Old runs cannot claim the new work. An interrupted dispatch may leave unstarted rows waiting for recovery. Drain previously deployed workers before migration.

OpenRouter receives first name, title, company, offer, audience, tone notes and one verified excerpt. It can select the exact complete sentence, tone and angle. Generated prose and URLs have no rendering slot. A miss, rate limit or rejected selection yields no prospect claim, source or snippet. Only free routes are allowed with zero prompt, completion and request price ceilings. See [provider routing](https://openrouter.ai/docs/guides/routing/provider-selection). Confirm upstream pricing, data retention, rate limits and provider access before promising volume.

Matching is deliberately conservative. It checks visible sentence text after typography and HTML normalization, attribution and relevance. Third-party coverage requires explicit company and domain attribution. It cannot establish publisher truth, detect every stale page or prove the imported domain belongs to the company. Complex offers may be omitted. Customer-supplied descriptions and human edits need review. A changed approved body returns to review without restoring or charging another approval. The proof card remains separate from the outgoing text. The model never verifies the user's sender claims.

### Fictional examples

The previous recruiting pitch said “We help teams plan hiring.” The revised opener for a hospital reads “I read this in an update — ‘We are hiring nurses for rural clinics.’ I wondered what would make the location a good fit for a candidate. We recruit nurses for rural hospitals.” The question asks about the role brief.

The workflow pitch used to say “We help teams plan their workflows.” The revised offer stays “We build workflow integrations for manufacturers.” The next touch asks what should happen if one tool stops responding during a handoff.

The generic fallback previously offered “a small pilot.” The new unsourced sequence says “We restore antique pipe organs.” It asks about when to bring in a specialist and makes no claims about the recipient.

To inspect all four touches for all eight fictional cases locally, run `$env:SHOW_FICTIONAL="1"; node_modules/.bin/tsx --test tests/destinations.test.ts` in PowerShell. These scenarios use mocked inputs. They check lengths for the fixtures, not every possible offer.

## Configuration by environment

Keep separate accounts, secrets, databases, OAuth registrations and provider test modes for local development, preview and production. Never prefix secrets with NEXT_PUBLIC. See [.env.example](.env.example). Set the following in the named environments.

| Environment | Variables |
| --- | --- |
| Vercel | DATABASE_URL (pooled), NEXT_PUBLIC_APP_URL (exact public HTTPS origin, no trailing slash), NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in, NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up, NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/dashboard, NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/select-org, TRIGGER_SECRET_KEY (matching production or development project environment) |
| Trigger.dev | DATABASE_URL, TAVILY_API_KEY, OPENROUTER_API_KEY, OPENROUTER_MODEL=openrouter/free. For drafts add CLERK_SECRET_KEY and NEXT_PUBLIC_APP_URL |
| Both | TRIAL_RESEARCH_CENTS=300, PAID_RESEARCH_CENTS=10000 by default. Confirm these business limits independently of approval prices. For mailbox use the same MAILBOX_ENCRYPTION_KEY, GMAIL_DRAFTS, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_CALLBACK, OUTLOOK_DRAFTS, OUTLOOK_CLIENT_ID, OUTLOOK_CLIENT_SECRET, OUTLOOK_CALLBACK on both systems. Enable each provider independently after approval |
| Vercel billing | DODO_PAYMENTS_ENVIRONMENT=test_mode or live_mode, DODO_PAYMENTS_API_KEY, DODO_PAYMENTS_PRODUCT_ID (existing Pro), DODO_PAYMENTS_WEBHOOK_SECRET (legacy fallback DODO_PAYMENTS_WEBHOOK_KEY), PRICING_TIERS=false. Add DODO_STARTER_PRODUCT_ID only for the experiment |
| Optional | Preserve SMARTLEAD_ENCRYPTION_KEY for existing encrypted keys. NEXT_PUBLIC_SENTRY_DSN for monitoring. SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT only for authorized build uploads |
| Controlled migration shell | DATABASE_URL_UNPOOLED points to the correct direct endpoint. Verify target before running any migration |

Generate separate random mailbox key material per environment once with `node -p "require('crypto').randomBytes(32).toString('hex')"` in a private shell. Save in secret storage. Never paste into chat, logs or source. Changing it without re-encryption requires reconnection. Redact callback query strings, authorization headers, request bodies, database parameters and provider responses in all hosting, tracing and error tooling. Confirm retention and deletion settings before enabling OAuth.

### Exact web callbacks

| Provider | Local | Current Vercel host |
|---|---|---|
| Google | http://localhost:3000/api/mailbox/gmail | https://unscribe-two.vercel.app/api/mailbox/gmail |
| Microsoft | http://localhost:3000/api/mailbox/outlook | https://unscribe-two.vercel.app/api/mailbox/outlook |
| Dodo | /api/webhooks/dodo on a separate public sandbox HTTPS origin | https://unscribe-two.vercel.app/api/webhooks/dodo |

The Vercel host above is the supplied deployment. For a verified custom domain, replace the origin everywhere and register the exact replacement URLs. Avoid wildcard redirects. The fixed mailbox return route is /settings/integrations. Clerk login alone never grants mailbox access.

### Provider gates

- **Google Cloud** — Disabled by default. Enable Gmail API, create a Web OAuth client, set the exact redirect, consent branding, privacy URL, verified domain, support email and allowed test users. Uses openid, email and gmail.compose with offline access, S256 PKCE and one-use ten-minute state. Compose includes sending authority. Only [users.drafts.create](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.drafts/create?hl=en) is used for messages, with [UTF-8 MIME](https://developers.google.com/workspace/gmail/api/guides/drafts?hl=en). Complete restricted-scope verification and applicable recurring security assessment for server-side credentials and data. Review [Workspace policy](https://developers.google.com/workspace/gmail/api/policy?hl=en) and [Limited Use](https://developers.google.com/terms/api-services-user-data-policy). Google prohibits distribution of spam and unsolicited commercial mail. Obtain explicit eligibility confirmation for this use case before rollout. Do not assume draft-only access exempts the product. Keep disabled if not approved.
- **Microsoft Entra** — Disabled by default. Register a confidential Web application for organizational and personal Microsoft accounts, with the common v2 endpoint, exact web callback, client secret and delegated openid, email, offline_access and Mail.ReadWrite. No Mail.Send or application permissions. [Graph creates a draft via POST /me/messages](https://learn.microsoft.com/en-us/graph/api/user-post-messages?view=graph-rest-1.0). [PKCE flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow). Accounts must return an email identity and have a usable mailbox. Tenant consent restrictions may require administrator approval, publisher verification or block access. Confirm [Microsoft API terms](https://learn.microsoft.com/en-us/legal/microsoft-apis/terms-of-use) including marketing data restrictions. Never use Graph data for targeting. Validate personal, organizational and restricted tenants separately.
- **Smartlead** — Existing keys can be disconnected. [Campaign API](https://api.smartlead.ai/reference/add-leads-to-a-campaign) offers status checks, but status may change between a check and upload. [Terms](https://www.smartlead.ai/new-terms-and-conditions) restrict unsolicited commercial use. No direct enrollment.
- **Instantly** — Reviewed the [v2 specification](https://api.instantly.ai/openapi/api_v2.json) and [terms](https://instantly.ai/terms). A campaign assignment or list ID alone does not attest to disabled automation. Direct API access is disabled. For either service, a Pro user can explicitly download approved CSV and manually map email, first_name, last_name, company and touch_1 through touch_4 to an inactive destination. Review automation rules and policy first. No provider keys are required for this fallback. No activation, scheduling or sending is performed.
- **Clerk** — Use a production instance and verified domain, enable organizations and admin/member roles, set the organization maximum to three including owner and confirm existing overrides. Turn off personal bypass. Configure branding as Unscrib. Verify the API can set per-organization maximum memberships to one and three before Starter activation. A preflight counts members and outstanding invitations. Tier changes recheck around the Clerk update. Clerk and Postgres cannot commit atomically. Reconcile provider limits, webhook retries and concurrent invite acceptance manually if interrupted. Do not remove any member automatically. Keep plan changes through support until verified.
- **Dodo** — Keep the current verified USD 149 product. In a sandbox configure only the separate USD 49 Starter test product when authorized. Current validation expects quantity one, monthly recurrence, 20-year subscription period, no discount or introductory trial. Check merchant/KYC onboarding, prices, portal settings and disable self-service product swaps. Configure signed subscription, payment, refund and dispute events. Validate paid service periods, duplicate deliveries, renewal, pause, resume, period-end cancellation and refund handling in test mode. Full refunds and disputes require reconciliation. Never reuse test credentials in live mode.

## Rollout and rollback

1. Keep both mailbox flags and PRICING_TIERS false. Back up and confirm migration journal 0000–0004 and the applicable restore point. Freeze mutations and drain jobs. In a separately authorized release window run `npm run db:migrate` with the reviewed direct target. This applies [0005](drizzle/0005_dispatch_mailboxes_tiers.sql) including functions and the edit trigger. Never use schema push. Local tests use embedded disposable Postgres only.
2. From the reviewed project root run `npm ci`, `npx trigger.dev@4.9.10 login` and `npm run trigger:deploy` after selecting the correct production project in trigger.config.ts. Confirm start-campaign-research, research-lead and save-mailbox-draft are registered with the intended environment. For isolated local development use `npm run trigger:dev` instead. Do not dispatch production fixtures.
3. In Vercel select the linked Unscrib project, Settings → Environment Variables → Production, save the values, then deploy the reviewed source from the project root with `npx vercel login`, `npx vercel link` and `npx vercel --prod`. Verify the team and project prompts and avoid uploading local secrets. Redeploying an old build alone will omit uncommitted changes. Check public pages, auth redirects and worker connectivity before reopening writes.
4. Enable one approved mailbox provider at a time on worker and web, redeploy both and check using separately authorized consented test accounts. Disable the flag on both systems to stop new saves. Disconnect removes stored credentials. Also revoke the provider grant. An already in-flight provider request cannot be recalled.
5. To evaluate Starter set the distinct verified product ID and PRICING_TIERS=true in an isolated deployment and rebuild web pages. Only activate publicly after sandbox checks. Starter is $49 for 250 approvals and one total seat. Pro is $149 for 1,000 and three seats. Both include research, four touches, review, copy, CSV and authorized draft creation. Trial retains 50 lifetime approvals. Usage remains keyed to the verified period and lead. No resets on a plan switch. Unknown products fail closed and need review.
6. To roll back pricing set PRICING_TIERS=false and rebuild. Keep both product IDs and the migrated database for existing customers, pending checkout and webhook reconciliation. No automatic customer migrations. Use support to resolve outstanding checkouts and over-limit downgrades. Verify IDs, membership limits and the approval ledger before reopening checkout. Never roll back to a worker that ignores the dispatch fence. Keep copies, proof and CSV accessible.

## Indicative economics

Illustrative internal assumptions only. No vendor fee quote or validated willingness to pay. Assume full usage, 1.5 attempted searches per approval plus 10% retry overhead at an assumed $0.01 per search, free model inference, payment processing modeled at 5% plus $0.50, infrastructure allocation $4/$10 and support allocation $8/$20 per month. Processing and research are variable. Fixed overhead, refunds, tax, salaries, acquisition and engineering are excluded.

| Monthly | Starter | Pro |
|---|---:|---:|
| Revenue | $49 | $149 |
| Research | $4.13 | $16.50 |
| Payment fees | $2.95 | $7.95 |
| Variable gross contribution | $41.92 (85.6%) | $124.55 (83.6%) |
| After infrastructure and support | $29.92 | $94.55 |

This is not net profit. The default paid research budget of $100 can exceed Starter revenue. Measure attempts per approval, failure rates and abuse before enabling Starter. Review the budget independently of the approval cap. Check free routing capacity under expected load.

## Mailbox-only acceptance

- [ ] On an isolated authorized test environment, sign in as a new admin, choose a workspace and verify the dark default and saved light preference. Leave Smartlead disconnected.
- [ ] Import a fictional CSV including duplicate and excluded rows. Confirm cleanup, research one batch, refresh immediately and navigate away and back. Check the queue, source links and no-source questions.
- [ ] Edit a draft, approve it and verify exactly one allowance entry. Edit an approved body, confirm the review reset, then reapprove without an extra charge.
- [ ] Download full and approved CSV, verify formula escaping and suppression. Copy an email with no provider configured.
- [ ] After provider authorization is permitted, try denial, wrong account, revoked consent, expired credentials and reconnect. Verify another member cannot access a personal mailbox.
- [ ] In a dedicated authorized test mailbox, select one recipient, Touch 1 and plain subject. Read exact text and confirm once. Verify Drafts only, no sent item, no proof metadata, no automatic follow-ups. Repeat for Outlook. Never send a test email.
- [ ] Check a batch of up to 25 approved recipients. Verify repeated clicks, two tabs, edits, changed exclusions, disconnection and navigation. Inspect an ambiguous outcome manually in the correct mailbox. Never retry a writing or unconfirmed operation automatically. Escalate reconciliation to support. Confirmed failures can be selected again. Rate-limited saves have a one-minute minimum wait.
- [ ] Verify paused and canceled workspaces can still review and export. Test both product limits, renewal, invitation races and fourth-seat denial. Check mobile and desktop Clerk widgets, consent screens, hydration, filters, pagination and scroll with real authenticated navigation.

## Working-tree inventory

67 paths, including prior work and this report. M indicates a modified tracked file and ?? indicates an untracked file. No files were staged.

```text
 M .env.example
 M AGENTS.md
 M app/(app)/campaigns/[id]/actions.ts
 M app/(app)/campaigns/[id]/export/actions.ts
 M app/(app)/campaigns/[id]/export/page.tsx
 M app/(app)/campaigns/[id]/page.tsx
 M app/(app)/layout.tsx
 M app/(app)/settings/billing/actions.ts
 M app/(app)/settings/billing/page.tsx
 M app/(app)/settings/integrations/actions.ts
 M app/(app)/settings/integrations/page.tsx
 M app/(app)/settings/team/page.tsx
 M app/api/campaigns/[id]/export/route.ts
 M app/globals.css
 M app/layout.tsx
 M app/page.tsx
 M app/pricing/page.tsx
 M app/privacy/page.tsx
 M app/refund/page.tsx
 M app/select-org/page.tsx
 M app/terms/page.tsx
 M components/app/sidebar.tsx
 M components/app/team-profile.tsx
 M components/billing/billing-panel.tsx
 M components/campaigns/start-research-button.tsx
 M components/dashboard/dashboard-empty-state.tsx
 M components/export/export-panel.tsx
 M components/integrations/smartlead-settings.tsx
 M components/marketing/faq-accordion.tsx
 M components/marketing/pricing-card.tsx
 M components/review/review-queue.tsx
 M components/ui/toast.tsx
 M db/queries/billing.ts
 M db/queries/campaigns.ts
 M db/queries/export.ts
 M db/queries/leads.ts
 M db/schema.ts
 M drizzle/meta/_journal.json
 M lib/billing-sync.ts
 M lib/crypto.ts
 M lib/dodo.ts
 M lib/research/draft.ts
 M lib/research/tavily.ts
 M lib/research/verify-url.ts
 M lib/validators/billing.ts
 M lib/validators/research.ts
 M package-lock.json
 M package.json
 M src/trigger/research.ts
 M tests/application.test.ts
 M tests/browser.mjs
 M tests/database.test.ts
 M tests/research-job.test.ts
?? RELEASE_QA.md
?? app/api/mailbox/[provider]/route.ts
?? db/queries/mailbox.ts
?? drizzle/0005_dispatch_mailboxes_tiers.sql
?? drizzle/meta/0005_snapshot.json
?? lib/mailbox-worker.ts
?? lib/mailbox.ts
?? lib/plans.ts
?? lib/research/relevance.ts
?? lib/seats.ts
?? lib/validators/mailbox.ts
?? src/trigger/mailbox.ts
?? tests/destinations.test.ts
?? tests/mailbox-auth.test.ts
```

## Final local verification

- `npm test` passed 37 of 37 with zero failures and zero skips. Database fixtures used disposable local PostgreSQL. Provider responses were simulated.
- `npm run test:browser` passed 192 layout checks with zero failures in Chrome across eight widths including 360, 390, 768, 1024 and 1440 pixels, in both themes. Retry and lifecycle assertions passed. The narrow breadcrumb was corrected. An intermittent 360px toast measurement during entry was fixed by waiting for button actionability before checking every edge.
- `npm run test:public` passed all 10 checks with zero failures across five public pages, three assets and two signed-out routes.
- Production build, TypeScript, ESLint and Git whitespace checks passed.

Authenticated browser fixtures substitute identity and router behavior. Verify real Clerk hydration, route changes, polling across reloads, Trigger retries, mailbox consent and draft persistence, billing webhooks and seat changes in an isolated staging workspace before rollout. No live provider delivery or production migration was tested.
