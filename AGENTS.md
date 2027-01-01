# Project Rules (Source-Linked Cold Email Review Queue)

## Product Boundary (v1)
We are building a human-in-the-loop cold-email review queue that sits between a customer's CSV lead list and Smartlead.
- **Strictly DO NOT build in v1:** auto-sending/autopilot, built-in lead database, email warmup/provisioning, LinkedIn outreach, unified reply inbox, CRM sync (HubSpot/Salesforce), or sequence A/B test builder.
- **Core invariant:** Nothing ever sends automatically. Every factual claim in a draft must carry a verified public `source_url`; if no valid source URL is found, set `claim = null` and write a plain relevance-based opener with zero invented compliments.
- **Data ownership invariant:** Never delete a user's workspace, campaigns, leads, drafts, or source URLs on cancel or pause. CSV export stays unlocked forever.
- **Cost-cap invariant:** Track `api_cost_cents` on every lead row. Abort/stop a lead's research & draft job if cost reaches 10 cents (hard cap 20 cents).

## Locked Tech Stack
- **Framework:** Next.js (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui
- **Auth & Teams:** Clerk (`auth()` + Clerk Organizations, max 3 seats per $149/mo workspace)
- **Database:** Neon Postgres + Drizzle ORM
- **Background Jobs:** Trigger.dev v4 (schema tasks, server-side dispatch)
- **CSV:** `papaparse` (parse & export directly from Postgres; no S3/file storage in v1)
- **Research & LLM:** Tavily or Exa for search + OpenRouter free routing (openrouter/free) for strict JSON drafts
- **Sender Push:** Smartlead API (push only `approved` leads)
- **Billing:** Dodo Payments ($149/mo flat, pause anytime, 1-click cancel)
- **Monitoring:** Sentry (added in final step)

## Code Conventions
- Keep all DB queries inside `db/queries/<entity>.ts` (never scatter raw Drizzle queries across UI components).
- Keep all Drizzle table definitions inside `db/schema.ts`.
- Keep all Trigger.dev tasks inside `src/trigger/`.
- Keep all Zod validation schemas inside `lib/validators/<entity>.ts`.
- Keep shared UI primitives in `components/ui/` (shadcn/ui) and feature components in `components/<feature>/`.
- Use Server Actions or Route Handlers under `app/api/` for mutations — validate every input with Zod and check Clerk `userId` + `orgId` before touching data.
- Never hardcode secrets or API keys; read from `process.env`.
- Keep implementations primitive and minimal. Do not add unrequested abstractions, extra libraries, or complex patterns.
- Whenever a new reusable pattern is introduced (forms, API routes, error handling), ask before or update `AGENTS.md` so future tasks follow it.

## Auth Convention
- Reuse `requireWorkspaceContext()` from `lib/auth.ts` in every protected Server Component, Server Action, and Route Handler instead of calling Clerk `auth()` inconsistently.
- In pages/layouts/Server Actions, call `const { userId, orgId } = await requireWorkspaceContext();` (redirects to `/sign-in` if `!userId` and `/select-org` if `!orgId`). With `cacheComponents: true`, wrap Server Component calls inside `<Suspense>`.
- In Route Handlers under `app/api/`, call `await requireWorkspaceContext({ redirectOnMissing: false })` and catch `WorkspaceAuthError` to return its HTTP `status` (`401` / `403`).
- Always scope every database query and mutation by `orgId`.

## Database & Tenant Isolation Convention
- Every query helper in `db/queries/*` must accept `workspaceId` (resolved from `orgId` via `getOrCreateWorkspaceByClerkOrgId(orgId)`) and filter every read/write by `workspaceId`.
- Never trust a client-sent `workspaceId` in Server Actions, Route Handlers, or form payloads.
- Always keep `onDelete: "restrict"` on foreign keys referencing `workspaces.id` so user data is never accidentally wiped.

## Server Actions & Forms Convention
- Validate every Server Action input with Zod schemas from `lib/validators/`.
- Call `requireWorkspaceContext({ redirectOnMissing: false })` and resolve `workspaceId` via `getOrCreateWorkspaceByClerkOrgId(orgId)` at the top of every mutation Server Action.
- Return typed `{ ok: true, ... } | { ok: false, error: string }` results instead of throwing raw errors to client forms.
- Call `revalidatePath(...)` after successful writes so Server Components reflect updated Postgres state immediately.

## Trigger.dev Convention
- Dispatch start-campaign-research from authenticated server actions with IDs only. Batch research-lead tasks in groups of 100 with per-run lead idempotency, concurrency 5 and 3 attempts. Reserve work in Postgres before calling providers. Retry writes without resubmitting searches.
- All candidate URLs from search must pass `verifyPublicUrl()` in `lib/research/verify-url.ts` (HTTP/HTTPS only, private/localhost/metadata IPs blocked, final redirect URL re-checked for SSRF).
- Never trust the LLM with `sourceUrl` or `sourceSnippet`; overwrite them in code from the verified search candidate or force `claim = sourceUrl = sourceSnippet = null` when no verified source exists.

## Production integrity
- Use approve_leads for every approval. Keep status analytics separate from workspace_allowance and reserve provider work before making requests.
- Deploy versioned migrations with drizzle-kit migrate. Schema push omits required PostgreSQL functions.
- Use adminOnly for billing and integration mutations. Return safe errors and log only allowlisted diagnostics.
- Run npm test with a disposable local PostgreSQL cluster. Never use an application database for fixtures.

## Git Rules
- NEVER create branches, worktrees, or commits automatically.
- Only stage, commit, or push when the user explicitly asks in the current message.
- Leave all changes uncommitted in the working tree so the user can review and verify first.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## Optional destinations and tier experiment
- Permit explicit personal mailbox authorization by admins and saving selected approved touches to Drafts only. Reserve each version once, never automatically retry uncertain writes. No send, inbox sync or campaign enrollment. Offer approved CSV when a safe inactive destination cannot be guaranteed.
- Keep the default offer and verified legacy Pro rights. PRICING_TIERS enables Starter checkout only. Enforce tier through verified product mapping and workspace_allowance.
