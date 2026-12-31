# Environment setup

Use Node 24 LTS or a compatible later runtime, npm ci, and a private .env.local. Copy only missing names from .env.example. Never replace an existing encryption key. After changes restart the local server. On Vercel set Project → Settings → Environment Variables separately for Development, Preview and Production, then redeploy. Public names are bundled at build time. Do not expose private credentials via NEXT_PUBLIC_.

| Scope | Variables | Local inspection |
|---|---|---|
| Authenticated app | DATABASE_URL (pooled), NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY | Present. Database scheme looks valid. No credential or connectivity test |
| Migration | DATABASE_URL_UNPOOLED (direct recommended, pooled fallback) | Present |
| Clerk routing | NEXT_PUBLIC_CLERK_SIGN_IN_URL, NEXT_PUBLIC_CLERK_SIGN_UP_URL, NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL, NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL | Present. Recommended paths in .env.example |
| Public origin | NEXT_PUBLIC_APP_URL | Missing. Local fallback http://localhost:3000. Set the canonical HTTPS origin in production |
| Hosted research | INNGEST_EVENT_KEY, INNGEST_SIGNING_KEY | Present. Local CLI can run without hosted keys |
| Research providers | TAVILY_API_KEY, OPENROUTER_API_KEY | Both present locally. Use a server-only [OpenRouter key](https://openrouter.ai/keys) for openrouter/free. Free model availability and rate limits vary. |
| Safety overrides | TRIAL_RESEARCH_CENTS, PAID_RESEARCH_CENTS | Present. Defaults 300 and 10000. Whole cents, zero disables new calls |
| Billing | DODO_PAYMENTS_ENVIRONMENT, DODO_PAYMENTS_API_KEY, DODO_PAYMENTS_PRODUCT_ID, DODO_PAYMENTS_WEBHOOK_SECRET | Present. Recognized mode, validity and product unverified. Legacy DODO_PAYMENTS_WEBHOOK_KEY is a fallback only |
| Smartlead | SMARTLEAD_ENCRYPTION_KEY | Present. Required for connection and push. Use the same 32-byte secret across deployments accessing the same saved records. Never derive a replacement for existing data |
| Monitoring | NEXT_PUBLIC_SENTRY_DSN, SENTRY_AUTH_TOKEN, SENTRY_ORG, SENTRY_PROJECT | Only SENTRY_AUTH_TOKEN missing. DSN enables reporting. Last three enable source map upload. Optional for local work |

Presence reflects .env.local only. No production settings were read. Clerk webhooks, Exa and Anthropic are unused. Next manages NODE_ENV and NEXT_RUNTIME. Neon tooling may supply branch metadata that the application does not require. Drizzle and operator commands must run from the project root in the correct environment. Vercel builds must never mutate the database.

Use npm run dev for the app. For local background jobs use npx inngest-cli@latest dev -u http://localhost:3000/api/inngest in a separate terminal with isolated credentials. Do not start real research during fixture tests. For local signed payment tests use a protected development environment with a public HTTPS endpoint for Dodo, separate test credentials and an isolated database.

## Production authentication gate

Local Clerk keys are development credentials. The deployed sign-in HTML advertised a development publishable key during QA. Private production settings remain unverified.

1. Configure Clerk Production with the Unscrib display name, logo, email templates, verified domain, DNS and OAuth callbacks. Match allowed redirects to the HTTPS NEXT_PUBLIC_APP_URL.
2. Enable Organizations and set the server membership limit to 3 including the owner. Check existing organization overrides. Test refusal of a fourth membership via invite and API. Restrict deletion to trusted admins. Deleting a Clerk organization can orphan access to retained data.
3. Set matching production keys in Vercel Production (pk_live and sk_live prefixes, secret server only). Configure /sign-in and /sign-up with /dashboard and /select-org fallback destinations respectively. Rebuild and test login, logout, organization switching and admin permissions. Keep preview credentials isolated.
