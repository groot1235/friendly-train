import test from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import { workspaceContext } from "@/lib/auth";
import { transientConnectionError } from "@/db/queries/workspaces";
import { paidPeriod } from "@/lib/billing-sync";
import { POST } from "@/app/api/webhooks/dodo/route";
import { createCampaignWithLeadsSchema } from "@/lib/validators/campaigns";
import { classifyCsvLeads } from "@/lib/csv-cleanup";
import { renderSequence, draftSequenceForLead } from "@/lib/research/draft";
import { searchLeadContext } from "@/lib/research/tavily";
import http from "node:http";
import { Readable } from "node:stream";
import { isSafePublicUrl, verifyPublicUrl } from "@/lib/research/verify-url";
import {
  pushLeadsToSmartleadCampaign,
  type SmartleadLeadPayload,
} from "@/lib/smartlead";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { sanitizeEvent } from "@/lib/monitoring";
import { dispatchFailure } from "@/lib/research/dispatch";

test("queue errors distinguish rejected requests from accepted runs without leaking details", () => {
  const cause = new Error("sensitive test value");
  for (const [status, message] of [
    [401, /rejected access/],
    [403, /rejected access/],
    [404, /task not found/],
    [422, /rejected the research request/],
    [429, /rate limited/],
    [500, /before retrying/],
  ] as const) {
    const output = dispatchFailure(Object.assign(cause, { status }));
    assert.match(output, message);
    assert.doesNotMatch(output, /sensitive/);
  }
  assert.match(
    dispatchFailure(
      new Error("Resource run_abc was already created, but token failed"),
    ),
    /accepted/,
  );
});

test("missing login, organization, and role fail closed", () => {
  const options = { redirectOnMissing: false, adminOnly: true };
  assert.throws(() => workspaceContext({ userId: null }, options), {
    status: 401,
  });
  assert.throws(() => workspaceContext({ userId: "u" }, options), {
    status: 403,
  });
  assert.throws(
    () =>
      workspaceContext(
        { userId: "u", orgId: "w", orgRole: "org:member" },
        options,
      ),
    { status: 403 },
  );
  assert.equal(
    workspaceContext({ userId: "u", orgId: "w", orgRole: "org:admin" }, options)
      .orgId,
    "w",
  );
});
test("temporary network errors only", () => {
  const error = (code: string) =>
    new Error("query", { cause: Object.assign(new Error(), { code }) });
  for (const code of ["ECONNRESET", "ETIMEDOUT", "57P03"])
    assert.ok(transientConnectionError(error(code)));
  for (const code of ["28P01", "42501", "42P01", "42703"])
    assert.ok(!transientConnectionError(error(code)));
});
test("Dodo service period requires settled, matching, undisputed payment", () => {
  const s = {
    subscription_id: "sub",
    customer: { customer_id: "c" },
    previous_billing_date: "2026-03-01T00:00:00Z",
    next_billing_date: "2026-04-01T00:00:00Z",
  } as Parameters<typeof paidPeriod>[0];
  const p = {
    customer: s.customer,
    status: "succeeded",
    service_periods: [
      {
        subscription_id: "sub",
        starts_at: s.previous_billing_date,
        ends_at: s.next_billing_date,
        proration_factor: "1",
      },
    ],
  } as Parameters<typeof paidPeriod>[1][number];
  assert.equal(paidPeriod(s, [p])?.start, s.previous_billing_date);
  assert.equal(paidPeriod(s, [{ ...p, status: "failed" }]), null);
  assert.equal(paidPeriod(s, [{ ...p, refund_status: "full" }]), null);
  assert.equal(paidPeriod(s, [{ ...p, dispute_status: "dispute_lost" }]), null);
  assert.equal(paidPeriod({ ...s, subscription_id: "different" }, [p]), null);
});
test("Dodo SDK rejects a forged raw webhook before database access", async () => {
  process.env.DODO_PAYMENTS_ENVIRONMENT = "test_mode";
  process.env.DODO_PAYMENTS_WEBHOOK_SECRET =
    "whsec_" + Buffer.from(crypto.randomUUID()).toString("base64");
  const r = await POST(
    new Request("http://localhost/api/webhooks/dodo", {
      method: "POST",
      body: "{}",
      headers: {
        "webhook-id": "fixture",
        "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
        "webhook-signature": "v1,invalid",
      },
    }),
  );
  assert.equal(r.status, 401);
});
test("quoted and multiline UTF-8 CSV, suppression, duplicates and limits", () => {
  const rows = Papa.parse<Record<string, string>>(
    'email,name\nA@EXAMPLE.org,"Zoë,\nTeam"\na@example.org,X\nb@blocked.org,B\nc@example.org,C\nbad,X',
    { header: true },
  ).data;
  const input = {
    context: { name: "Demo", offer: "Test product", icp: "Teams" },
    mapping: { email: "email", firstName: "name" },
    rows,
  };
  assert.ok(createCampaignWithLeadsSchema.safeParse(input).success);
  assert.ok(
    !createCampaignWithLeadsSchema.safeParse({
      ...input,
      mapping: { email: "missing" },
    }).success,
  );
  assert.ok(
    !createCampaignWithLeadsSchema.safeParse({
      ...input,
      rows: Array(2001).fill(rows[0]),
    }).success,
  );
  const result = classifyCsvLeads(
    rows,
    input.mapping,
    new Set(["c@example.org"]),
    { emails: new Set(), domains: new Set(["blocked.org"]) },
  );
  assert.deepEqual(
    result.leads.map((l) => l.exclusionReason),
    [
      null,
      "duplicate_email",
      "suppressed_domain",
      "already_contacted",
      "invalid_email",
    ],
  );
  assert.equal(result.leads[0].firstName, "Zoë,\nTeam");
});
test("source rules, missing providers and no-source fallback", async () => {
  for (const host of [
    "localhost",
    "127.1",
    "[::1]",
    "[::ffff:127.0.0.1]",
    "169.254.169.254",
    "100.64.0.1",
    "198.18.0.1",
    "192.0.2.1",
    "user@site.org",
    "site.org:8080",
  ])
    assert.equal(isSafePublicUrl("https://" + host), false);
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.TAVILY_API_KEY;
  const lead = {
    firstName: null,
    lastName: null,
    company: "Example",
    email: "fiction@example.org",
    website: null,
    title: null,
  };
  const data = {
    offer: "workflow planning",
    icp: "Teams",
    toneNotes: null,
    lead,
    verifiedSource: null,
  };
  assert.equal((await draftSequenceForLead(data)).claim, null);
  const source = {
    url: "https://example.org",
    snippet: "Our new office opened in July.",
    title: "Example",
  };
  const selection = {
    claim: source.snippet,
    topic: data.offer,
    tone: "gentle",
  };
  assert.equal(
    renderSequence({ ...data, verifiedSource: source }, selection).sourceUrl,
    source.url,
  );
  assert.equal(
    renderSequence(
      { ...data, verifiedSource: source },
      { ...selection, claim: "Invented claim about business." },
    ).sourceUrl,
    null,
  );
  await assert.rejects(
    draftSequenceForLead({ ...data, verifiedSource: source }),
    /OpenRouter/,
  );
  await assert.rejects(searchLeadContext(lead), /TAVILY/);
});
test("mock Smartlead counts only confirmed uploads", async (t) => {
  const replies = [
    { upload_count: 1 },
    { upload_count: 0, duplicate_count: 1 },
    {},
  ];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: { body: string }) => {
      const body = JSON.parse(options.body);
      assert.equal(body.lead_list.length, 1);
      assert.ok(Object.values(body.settings).every((v) => v === false));
      return Response.json(replies.shift());
    },
  );
  const result = await pushLeadsToSmartleadCampaign(
    "fixture",
    "1",
    ["a", "b", "c"].map((id) => ({ id }) as SmartleadLeadPayload),
  );
  assert.deepEqual(result, {
    pushedCount: 1,
    skippedCount: 1,
    failedBatches: 1,
    pushedLeadIds: ["a"],
  });
});
test("encryption missing key and local round trip, sanitized errors", () => {
  delete process.env.SMARTLEAD_ENCRYPTION_KEY;
  assert.throws(() => encryptSecret("fixture"));
  process.env.SMARTLEAD_ENCRYPTION_KEY = crypto
    .randomUUID()
    .replaceAll("-", "")
    .repeat(2);
  assert.equal(decryptSecret(encryptSecret("fixture")), "fixture");
  assert.ok(
    !JSON.stringify(
      sanitizeEvent({
        type: undefined,
        message: "private",
        request: { url: "private" },
        exception: { values: [{ value: "private" }] },
      }),
    ).includes("private"),
  );
});
test("mock Tavily and OpenRouter constrain research to supplied evidence", async (t) => {
  process.env.OPENROUTER_API_KEY = crypto.randomUUID();
  process.env.TAVILY_API_KEY = crypto.randomUUID();
  const claim = "The example team opened a new office.";
  const lead = {
    firstName: null,
    lastName: null,
    company: "Example",
    email: "demo@example.org",
    website: null,
    title: null,
  };
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname === "api.tavily.com")
        return Response.json({
          results: [
            { url: "https://example.org", title: "Example", content: claim },
          ],
        });
      if (url.hostname === "openrouter.ai") {
        const req = new Request(input, init);
        assert.equal(url.pathname, "/api/v1/chat/completions");
        assert.equal(
          req.headers.get("Authorization"),
          "Bearer " + process.env.OPENROUTER_API_KEY,
        );
        assert.equal((await req.json()).model, "openrouter/free");
        return Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  claim,
                  topic: "planning",
                  tone: "gentle",
                }),
              },
            },
          ],
        });
      }
      throw new Error("Unexpected provider");
    },
  );
  const search = await searchLeadContext(lead);
  const sequence = await draftSequenceForLead({
    lead,
    offer: "workflow planning",
    icp: "teams",
    toneNotes: null,
    verifiedSource: search.results[0],
  });
  assert.equal(sequence.estimatedCostCents, 0);
  assert.equal(sequence.claim, claim);
  assert.equal(sequence.sourceUrl, "https://example.org");
});

test("free router rate limit falls back to a plain draft without retry", async (t) => {
  process.env.OPENROUTER_API_KEY = crypto.randomUUID();
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: { message: "rate limit" } }, { status: 429 }),
  );
  const output = await draftSequenceForLead({
    offer: "planning",
    icp: "teams",
    toneNotes: null,
    lead: {
      email: "test@example.org",
      firstName: null,
      lastName: null,
      title: null,
      website: null,
      company: null,
    },
    verifiedSource: {
      url: "https://example.org",
      title: "Example",
      snippet: "The team opened a new office.",
    },
  });
  assert.equal(mock.mock.callCount(), 1);
  assert.equal(output.claim, null);
  assert.equal(output.sourceUrl, null);
  assert.equal(output.estimatedCostCents, 0);
});

test("public verification requires visible matching evidence and checks redirects", async (t) => {
  const url = "http://93.184.216.34/";
  const snippet = "The team opened a new office.";
  let redirect = false;
  const request = t.mock.method(
    http,
    "get",
    (_url: URL, _opts: unknown, done: (res: Readable) => void) => {
      const res = Readable.from([Buffer.from("<p>" + snippet + "</p>")]);
      done(
        Object.assign(res, {
          statusCode: redirect ? 302 : 200,
          headers: {
            "content-type": "text/html",
            location: "http://localhost/",
          },
        }),
      );
      return res;
    },
  );
  assert.deepEqual(await verifyPublicUrl(url, snippet), { url, snippet });
  assert.equal(
    await verifyPublicUrl(url, "This sentence was never published."),
    null,
  );
  redirect = true;
  assert.equal(await verifyPublicUrl(url, snippet), null);
  assert.equal(request.mock.callCount(), 3);
});
