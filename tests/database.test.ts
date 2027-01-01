import * as mail from "@/db/queries/mailbox";
import { saveOperation } from "@/lib/mailbox-worker";
import { renderSequence } from "@/lib/research/draft";
import {
  getCampaignResearchSummary,
  beginResearch,
  reserveResearch,
  saveLeadDraftAndComplete,
  recomputeCampaignResearchStatus,
  getPendingKeptLeadsForCampaign,
} from "@/db/queries/leads";
import { createHmac, randomBytes } from "node:crypto";
import { POST } from "@/app/api/webhooks/dodo/route";
import { reserveCheckout } from "@/db/queries/billing";
import { neonConfig } from "@neondatabase/serverless";
import {
  createCampaignWithLeads,
  getCampaignById,
} from "@/db/queries/campaigns";
import {
  listExportRowsForCampaign,
  claimPush,
  getCampaignExportSummary,
} from "@/db/queries/export";
import { bulkApproveLeads, updateDraftTouches } from "@/db/queries/review";
import { resolveLegacyUsage } from "@/db/queries/billing";
import {
  getWorkspaceDashboardOverview,
  getWorkspaceQuotaSnapshot,
} from "@/db/queries/workspaces";
import { classifyCsvLeads } from "@/lib/csv-cleanup";
import test from "node:test";
import assert from "node:assert/strict";
import { rmSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

test("isolated Postgres migrations and workspace invariants", async (t) => {
  const databaseDir = mkdtempSync(join(tmpdir(), "unscrib-"));
  const pg = new EmbeddedPostgres({
    databaseDir,
    port: 52000 + Math.floor(Math.random() * 10000),
    password: crypto.randomUUID(),
    initdbFlags: ["--encoding=UTF8"],
    persistent: true,
    onLog: () => {},
    autoRehydrateSymlinks: true,
  });
  await pg.initialise();
  await pg.start();
  const a = pg.getPgClient(),
    b = pg.getPgClient();
  t.after(async () => {
    await Promise.all([a.end(), b.end()]);
    await pg.stop();
    rmSync(databaseDir, { recursive: true, maxRetries: 12, retryDelay: 200 });
  });
  await Promise.all([a.connect(), b.connect()]);
  const query = async (s: string, args: unknown[] = []) =>
    (await a.query(s, args)).rows;
  const migrate = (path: string) =>
    a.query(readFileSync("drizzle/" + path, "utf8"));
  const [base, ...rest] = readdirSync("drizzle")
    .filter((s) => s.endsWith(".sql"))
    .sort();
  await migrate(base);
  const [{ id: w }, { id: other }] = await query(
    "insert into workspaces(clerk_org_id) values('test'),('other') returning id",
  );
  const [{ id: c }] = await query(
    "insert into campaigns(workspace_id,name,offer,icp) values($1,'test','offer','icp') returning id",
    [w],
  );
  const ids = (
    await query(
      "insert into leads(workspace_id,campaign_id,email,research_status) select $1,$2,i||'@example.org','no_source' from generate_series(1,1054) i returning id",
      [w, c],
    )
  ).map((r) => r.id);
  await query(
    "insert into drafts(workspace_id,lead_id) select workspace_id,id from leads",
  );
  await query("update leads set review_status='approved' where id=$1", [
    ids[0],
  ]);
  const [{ id: legacy }] = await query(
    "insert into workspaces(clerk_org_id,plan_status) values('legacy','active') returning id",
  );
  const [{ id: oldCampaign }] = await query(
    "insert into campaigns(workspace_id,name,offer,icp) values($1,'legacy','offer','icp') returning id",
    [legacy],
  );
  const [{ id: oldLead }] = await query(
    "insert into leads(workspace_id,campaign_id,email,review_status) values($1,$2,'old@example.org','approved') returning id",
    [legacy, oldCampaign],
  );
  for (const file of rest) await migrate(file);
  const allowance = async () =>
    (
      await query(
        "select q.* from workspaces w, lateral workspace_allowance(w,now()) q where id=$1",
        [w],
      )
    )[0];
  const approve = async (list: string[], client = a, wid = w) =>
    (
      await client.query("select approve_leads($1,$2,$3) problem", [
        wid,
        c,
        list,
      ])
    ).rows[0].problem;
  await t.test(
    "trial backfill, tenant isolation, bulk rollback and concurrency",
    async () => {
      assert.equal(
        (await query("select approved_at from approval_usage"))[0].approved_at,
        null,
      );
      assert.equal(
        (
          await query(
            "select q.* from workspaces w,lateral workspace_allowance(w,now()) q where id=$1",
            [other],
          )
        )[0].used,
        0,
      );
      assert.match(await approve([ids[1]], a, other), /Selection/);
      assert.equal(await approve(ids.slice(1, 49)), null);
      assert.match(await approve(ids.slice(49, 51)), /1 approvals/);
      const results = await Promise.all([
        approve([ids[49]]),
        approve([ids[50]], b),
      ]);
      assert.equal(results.filter((x) => x === null).length, 1);
      await query("update leads set review_status='rejected' where id=$1", [
        ids[0],
      ]);
      assert.deepEqual(await allowance(), {
        used: 50,
        capacity: 50,
        available: true,
      });
      assert.equal(await approve([ids[0]]), null);
      assert.equal(
        (
          await query(
            "select used from workspaces w,lateral workspace_allowance(w,now()+interval '1 year') where id=$1",
            [w],
          )
        )[0].used,
        50,
      );
    },
  );
  const token = crypto.randomUUID();
  await query("update workspaces set checkout_token=$2 where id=$1", [
    w,
    token,
  ]);
  const sync = async (
    rev: number,
    key: string,
    state: string,
    start: string | null,
    end: string | null,
  ) =>
    (
      await query(
        "select apply_billing($1,$2,$3,'sub','customer',$4,$5,$6,$7,false) ok",
        [w, rev, key, token, state, start, end],
      )
    )[0].ok;
  const start = new Date(Date.now() - 86400000).toISOString(),
    end = new Date(Date.now() + 86400000).toISOString();
  await t.test(
    "verified periods, replay, pause, cancellation and reactivation",
    async () => {
      assert.equal(await sync(0, "activation", "active", start, end), true);
      assert.deepEqual(await allowance(), {
        used: 0,
        capacity: 1000,
        available: true,
      });
      assert.equal(await approve(ids.slice(51, 551)), null);
      assert.equal(await approve(ids.slice(551, 1051)), null);
      assert.match(await approve([ids[1052]]), /0 approvals/);
      assert.equal(await sync(1, "pause", "paused", null, null), true);
      assert.equal((await allowance()).available, false);
      assert.equal(await sync(2, "resume", "active", start, end), true);
      assert.equal((await allowance()).used, 1000);
      assert.equal(
        (
          await query(
            "select available from workspaces w,lateral workspace_allowance(w,w.period_end) where id=$1",
            [w],
          )
        )[0].available,
        false,
      );
      // Simulate clock advancing between provider cycles.
      await query(
        "update workspaces set period_end=now()-interval '1 hour' where id=$1",
        [w],
      );
      const next = (
        await query("select period_end from workspaces where id=$1", [w])
      )[0].period_end;
      assert.equal(
        await sync(
          3,
          "renew",
          "active",
          new Date(+next + 1).toISOString(),
          end,
        ),
        true,
      );
      assert.equal((await allowance()).used, 0);
      assert.equal(await approve([ids[1052]]), null);
      assert.equal(await sync(3, "renew", "active", start, end), true);
      assert.equal(await sync(4, "old", "active", start, end), false);
      assert.equal((await allowance()).used, 1);
      assert.equal(await sync(4, "cancel", "cancelled", null, null), true);
      assert.equal((await allowance()).available, false);
      assert.equal(
        (
          await query(
            "select count(*)::int n from approval_usage where kind<>'legacy'",
          )
        )[0].n,
        1051,
      );
      assert.equal(
        (await query("select count(*)::int n from drafts"))[0].n,
        1054,
      );
    },
  );
  // Execute actual Neon HTTP statements against the local server using a simulated HTTP transport.
  process.env.DATABASE_URL = "postgresql://fixture:fixture@localhost/fixture";
  neonConfig.fetchFunction = async (_url: string, init: RequestInit) => {
    const payload = JSON.parse(String(init.body));
    const results = [];
    await a.query("BEGIN");
    try {
      for (const { query, params } of payload.queries ?? [payload]) {
        const result = await a.query({
          text: query,
          values: params,
          rowMode: "array",
          types: { getTypeParser: () => (v: string) => v },
        });
        results.push({
          rows: result.rows,
          fields: result.fields,
          rowCount: result.rowCount,
          command: result.command,
        });
      }
      await a.query("COMMIT");
      return Response.json(payload.queries ? { results } : results[0]);
    } catch (error) {
      await a.query("ROLLBACK");
      throw error;
    }
  };
  await t.test(
    "signed Dodo activation, renewal replay and stale webhook use current mocked provider state",
    async (t) => {
      const [{ id }] = await query(
        "insert into workspaces(clerk_org_id) values('webhook') returning id",
      );
      const token = crypto.randomUUID();
      assert.equal(await reserveCheckout(id, token), true);
      assert.equal(await reserveCheckout(id, crypto.randomUUID()), false);
      const key = randomBytes(32);
      process.env.DODO_PAYMENTS_ENVIRONMENT = "test_mode";
      process.env.DODO_PAYMENTS_API_KEY = crypto.randomUUID();
      process.env.DODO_PAYMENTS_WEBHOOK_SECRET =
        "whsec_" + key.toString("base64");
      process.env.DODO_PAYMENTS_PRODUCT_ID = "fixture";
      const subscription = {
        subscription_id: "sub_mock",
        status: "active",
        product_id: "fixture",
        quantity: 1,
        currency: "USD",
        recurring_pre_tax_amount: 14900,
        payment_frequency_interval: "Month",
        payment_frequency_count: 1,
        previous_billing_date: start,
        next_billing_date: end,
        customer: { customer_id: "cust_mock" },
        metadata: { workspaceId: id, checkoutToken: token },
        cancel_at_next_billing_date: false,
      };
      const payment = {
        customer: subscription.customer,
        status: "succeeded",
        service_periods: [
          {
            subscription_id: "sub_mock",
            starts_at: start,
            ends_at: end,
            proration_factor: "1",
          },
        ],
      };
      let paid = false;
      t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
        const url = new URL(
          input instanceof Request ? input.url : String(input),
        );
        if (url.pathname.includes("/subscriptions/"))
          return Response.json(subscription);
        if (url.pathname.endsWith("/payments"))
          return Response.json({ items: paid ? [payment] : [] });
        throw Error("Unexpected provider request");
      });
      const send = async (delivery: string, type: string) => {
        const body = JSON.stringify({
          type,
          data: { subscription_id: "sub_mock" },
        });
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = createHmac("sha256", key)
          .update([delivery, timestamp, body].join("."))
          .digest("base64");
        return (
          await POST(
            new Request("http://localhost/api/webhooks/dodo", {
              method: "POST",
              headers: {
                "webhook-id": delivery,
                "webhook-timestamp": timestamp,
                "webhook-signature": "v1," + signature,
              },
              body,
            }),
          )
        ).status;
      };
      assert.equal(await send("early", "subscription.active"), 200);
      assert.equal((await getWorkspaceQuotaSnapshot(id)).remainingQuota, 0);
      paid = true;
      assert.equal(await send("paid", "subscription.renewed"), 200);
      assert.equal(await send("paid", "subscription.renewed"), 200);
      assert.equal(await send("late", "subscription.paused"), 200);
      assert.equal((await getWorkspaceQuotaSnapshot(id)).remainingQuota, 1000);
      assert.equal(
        (
          await query("select billing_revision from workspaces where id=$1", [
            id,
          ])
        )[0].billing_revision,
        3,
      );
    },
  );
  await t.test(
    "legacy paid hold rejects unrelated evidence before reconciliation",
    async () => {
      await query(
        "update workspaces set period_start=$2,period_end=$3 where id=$1",
        [legacy, start, end],
      );
      assert.equal((await getWorkspaceQuotaSnapshot(legacy)).remainingQuota, 0);
      await assert.rejects(resolveLegacyUsage(legacy, start, [ids[0]]));
      await resolveLegacyUsage(legacy, start, [oldLead]);
      assert.equal(
        (await getWorkspaceQuotaSnapshot(legacy)).remainingQuota,
        999,
      );
      const overview = await getWorkspaceDashboardOverview(w);
      assert.equal(overview.approvedCount, 1051);
      assert.equal(overview.usage, 1);
    },
  );
  await t.test(
    "atomic duplicate import, ownership, proof, canceled CSV, push reservation",
    async () => {
      const input = classifyCsvLeads(
        [
          { email: "x@example.org" },
          { email: "X@example.org" },
          { email: "y@example.org" },
        ],
        { email: "email" },
        new Set(),
        { emails: new Set(), domains: new Set() },
      );
      const context = {
        name: "Campaign",
        offer: "workflow reviews",
        icp: "teams",
      };
      const campaign = await createCampaignWithLeads(other, {
        ...input,
        context,
      });
      assert.equal(campaign.totalRows, 3);
      assert.equal(
        (await listExportRowsForCampaign(other, campaign.id)).length,
        3,
      );
      assert.equal((await listExportRowsForCampaign(w, c)).length, 1054);
      assert.equal(await getCampaignById(w, campaign.id), null);
      assert.equal((await listExportRowsForCampaign(w, campaign.id)).length, 0);
      await assert.rejects(
        createCampaignWithLeads(other, {
          ...input,
          context,
          leads: [input.leads[0], input.leads[0]],
        }),
      );
      assert.equal(
        (
          await query(
            "select count(*)::int n from campaigns where workspace_id=$1",
            [other],
          )
        )[0].n,
        1,
      );
      const [x, y] = await query(
        "select id from leads where workspace_id=$1 and exclusion_status='kept' order by email",
        [other],
      );
      await query(
        "insert into drafts(workspace_id,lead_id,claim,source_url) values($1,$2,'Evidence','https://example.org')",
        [other, x.id],
      );
      await query(
        "update leads set research_status='ready_for_review' where id=$1",
        [x.id],
      );
      assert.equal(
        await claimPush(other, campaign.id, x.id, crypto.randomUUID(), "1"),
        undefined,
      );
      assert.equal(
        await updateDraftTouches(w, campaign.id, x.id, "u", {
          touch1: "edit",
          touch2: "",
          touch3: "",
          touch4: "",
        }),
        null,
      );
      await bulkApproveLeads(other, campaign.id, [x.id, x.id]);
      await updateDraftTouches(other, campaign.id, x.id, "u", {
        touch1: "edit",
        touch2: "",
        touch3: "",
        touch4: "",
      });
      assert.equal(
        (await query("select claim from drafts where lead_id=$1", [x.id]))[0]
          .claim,
        "Evidence",
      );
      assert.equal(
        (await query("select review_status from leads where id=$1", [x.id]))[0]
          .review_status,
        "needs_review",
      );
      await bulkApproveLeads(other, campaign.id, [x.id]);
      assert.equal((await getWorkspaceQuotaSnapshot(other)).approvedCount, 1);
      assert.equal(
        (await getCampaignExportSummary(other, campaign.id))
          .unpushedApprovedCount,
        1,
      );
      await query(
        "insert into exclusions(workspace_id,type,value) values($1,'domain','example.org')",
        [other],
      );
      assert.equal(
        await claimPush(other, campaign.id, x.id, crypto.randomUUID(), "1"),
        undefined,
      );
      assert.ok(await claimPush(w, c, ids[0], crypto.randomUUID(), "1"));
      assert.equal(
        await claimPush(w, c, ids[0], crypto.randomUUID(), "1"),
        undefined,
      );
      const reserve = async (stage: string, budget = 10) =>
        (
          await query("select reserve_research($1,$2,$3,'run',$4,$5,100) ok", [
            other,
            campaign.id,
            y.id,
            stage,
            budget,
          ])
        )[0].ok;
      assert.ok(await reserve("search"));
      assert.ok(!(await reserve("search")));
      assert.ok(await reserve("draft", 1));
      assert.ok(!(await reserve("draft", 1)));
      assert.deepEqual(
        (
          await query(
            "select l.api_cost_cents,w.research_spend from leads l join workspaces w on w.id=l.workspace_id where l.id=$1",
            [y.id],
          )
        )[0],
        { api_cost_cents: 1, research_spend: 1 },
      );
      await query(
        "update leads set research_status='failed',api_cost_cents=10 where id=$1",
        [y.id],
      );
      assert.equal(
        (
          await query(
            "select reserve_research($1,$2,$3,'new','search',100,100) ok",
            [other, campaign.id, y.id],
          )
        )[0].ok,
        false,
      );
      const stats = await getCampaignResearchSummary(other, campaign.id);
      assert.equal(stats.blocked, 1);
      assert.equal(stats.retryableCount, stats.failed + stats.pending - 1);
      assert.equal(
        (await getPendingKeptLeadsForCampaign(other, campaign.id)).some(
          (row) => row.id === y.id,
        ),
        false,
      );
      assert.deepEqual(
        await getPendingKeptLeadsForCampaign(w, campaign.id),
        [],
      );
      await query(
        "update leads set research_status='failed',api_cost_cents=2, research_stage='draft' where id=$1",
        [y.id],
      );
      assert.equal(
        (await getPendingKeptLeadsForCampaign(other, campaign.id)).some(
          (row) => row.id === y.id,
        ),
        true,
      );
      for (const status of ["paused", "canceled"]) {
        await query("update workspaces set plan_status=$1 where id=$2", [
          status,
          other,
        ]);
        assert.equal(
          (await listExportRowsForCampaign(other, campaign.id)).length,
          3,
        );
        assert.equal(
          (await listExportRowsForCampaign(w, campaign.id)).length,
          0,
        );
      }
    },
  );
  await t.test(
    "Starter binding rejects product mismatch, idempotent delivery preserves usage",
    async () => {
      const [{ id }] = await query(
        "insert into workspaces(clerk_org_id) values('starter-billing') returning id",
      );
      const nonce = crypto.randomUUID();
      assert.equal(await reserveCheckout(id, nonce, "starter"), true);
      const apply = async (tier: string) =>
        (
          await query(
            "select apply_tier_billing($1,0,'starter-invoice','sub-starter','cust',$2,'active',$3,$4,false,$5) ok",
            [id, nonce, start, end, tier],
          )
        )[0].ok;
      assert.equal(await apply("pro"), false);
      assert.equal(await apply("unknown"), false);
      assert.equal(await apply("starter"), true);
      assert.equal(await apply("starter"), true);
      const snapshot = await getWorkspaceQuotaSnapshot(id);
      assert.equal(snapshot.monthlyQuota, 250);
      assert.equal(
        (
          await query("select billing_revision from workspaces where id=$1", [
            id,
          ])
        )[0].billing_revision,
        1,
      );
    },
  );
  await t.test(
    "both tiers serialize competing approvals at the last seat of quota",
    async () => {
      for (const capacity of [250, 1000]) {
        const [{ id: wid }] = await query(
          "insert into workspaces(clerk_org_id,tier,plan_status,period_start,period_end) values($1,$1,'active',now()-interval '1 day',now()+interval '1 day') returning id",
          [capacity === 250 ? "starter" : "pro"],
        );
        const [{ id: cid }] = await query(
          "insert into campaigns(workspace_id,name,offer,icp) values($1,'test','offer','icp') returning id",
          [wid],
        );
        const selected = (
          await query(
            "insert into leads(workspace_id,campaign_id,email,research_status) select $1,$2,n||'@example.org','no_source' from generate_series(1,$3::int)n returning id",
            [wid, cid, capacity + 1],
          )
        ).map((x) => x.id);
        await query(
          "insert into drafts(workspace_id,lead_id) select workspace_id,id from leads where workspace_id=$1",
          [wid],
        );
        const use = async (client: typeof a, leads: string[]) =>
          (
            await client.query("select approve_leads($1,$2,$3) problem", [
              wid,
              cid,
              leads,
            ])
          ).rows[0].problem;
        assert.equal(await use(a, selected.slice(0, capacity - 1)), null);
        const results = await Promise.all([
          use(a, [selected[capacity - 1]]),
          use(b, [selected[capacity]]),
        ]);
        assert.equal(results.filter((x) => x === null).length, 1);
        assert.equal((await getWorkspaceQuotaSnapshot(wid)).remainingQuota, 0);
      }
    },
  );
  await t.test(
    "CSV to reserved research, review, Gmail and Outlook without a sender service",
    async (t) => {
      const [{ id: wid }] = await query(
        "insert into workspaces(clerk_org_id) values('mail') returning id",
      );
      const csv = classifyCsvLeads(
        [{ email: "fiction@example.org" }],
        { email: "email" },
        new Set(),
        { emails: new Set(), domains: new Set() },
      );
      const campaign = await createCampaignWithLeads(wid, {
        ...csv,
        context: {
          name: "Example",
          offer: "We recruit nurses.",
          icp: "Hospitals",
        },
      });
      const cid = campaign.id;
      const [lead] = await listExportRowsForCampaign(wid, cid);
      assert.equal(await beginResearch(wid, cid, "first"), 1);
      assert.equal(await beginResearch(wid, cid, "double"), 0);
      await query(
        "update campaigns set heartbeat=now()-interval '15 minutes' where id=$1",
        [cid],
      );
      assert.equal(await beginResearch(wid, cid, "resume"), 1);
      assert.equal(
        await reserveResearch(wid, cid, lead.id, "first", "search"),
        false,
      );
      assert.equal(
        await reserveResearch(wid, cid, lead.id, "resume", "search"),
        true,
      );
      assert.equal(
        await reserveResearch(wid, cid, lead.id, "resume", "search"),
        false,
      );
      const draft = renderSequence(
        { ...campaign, lead, verifiedSource: null },
        null,
      );
      await saveLeadDraftAndComplete(wid, cid, lead.id, "resume", draft);
      await recomputeCampaignResearchStatus(wid, cid, "resume");
      assert.equal((await getCampaignById(wid, cid))?.status, "ready");
      assert.equal(await beginResearch(wid, cid, "replay"), 0);
      assert.deepEqual(await mail.preview(wid, cid, 1, "u", null), []);
      await bulkApproveLeads(wid, cid, [lead.id]);
      process.env.MAILBOX_ENCRYPTION_KEY = randomBytes(32).toString("hex");
      process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
      const urls: string[] = [];
      let response = 200,
        rotations = 0;
      t.mock.method(globalThis, "fetch", async (url: string) => {
        if (url.endsWith("/token")) {
          rotations++;
          return Response.json({
            access_token: "rotated",
            refresh_token: "next",
            expires_in: 3600,
          });
        }
        urls.push(url);
        return Response.json({ id: "mock" }, { status: response });
      });
      for (const provider of ["gmail", "outlook"] as const) {
        const k = provider.toUpperCase();
        for (const [suffix, value] of Object.entries({
          DRAFTS: "true",
          CLIENT_ID: "fixture",
          CLIENT_SECRET: "private",
          CALLBACK: "http://localhost:3000/api/mailbox/" + provider,
        }))
          process.env[k + "_" + suffix] = value;
        const owner = { workspaceId: wid, userId: "u", provider };
        const expired = await mail.startConsent(owner);
        await query(
          "update mailbox_states set expires=now()-interval '1 minute' where workspace_id=$1",
          [wid],
        );
        await assert.rejects(mail.consume(owner, expired.state));
        const { state, verifier } = await mail.startConsent(owner);
        await assert.rejects(mail.consume({ ...owner, userId: "v" }, state));
        await assert.rejects(mail.consume({ ...owner, workspaceId: w }, state));
        assert.equal(await mail.consume(owner, state), verifier);
        await assert.rejects(mail.consume(owner, state));
        const credentials = {
          access: "old",
          refresh: "fixture",
          expires: 0,
          email: "owner@example.org",
        };
        await mail.connect(owner, provider, credentials);
        await assert.rejects(mail.connect(owner, "wrong", credentials));
        const [box] = await mail.boxes(wid, "u");
        const reserve = async (touch: number) => {
          const [r] = await mail.preview(wid, cid, touch, "u", box.id);
          return mail.reserveWrite(
            box,
            r.id,
            touch,
            r.version,
            "Plain subject",
          );
        };
        await query("update workspaces set plan_status='paused' where id=$1", [
          wid,
        ]);
        assert.equal(await reserve(1), undefined);
        assert.equal((await listExportRowsForCampaign(wid, cid)).length, 1);
        await query("update workspaces set plan_status='trial' where id=$1", [
          wid,
        ]);
        const op = (await reserve(1))!;
        assert.ok(op);
        assert.equal(await reserve(1), undefined);
        response = 200;
        const run = (id: string) => saveOperation(wid, id, async () => true);
        await run(op);
        await run(op);
        assert.equal(
          (await mail.preview(wid, cid, 1, "u", box.id))[0].status,
          "saved",
        );
        assert.equal(await mail.access(box, provider), null);
        response = 503;
        await run((await reserve(2))!);
        assert.equal(await reserve(2), undefined);
        assert.equal(
          (await mail.preview(wid, cid, 2, "u", box.id))[0].status,
          "unconfirmed",
        );
        response = 429;
        await run((await reserve(3))!);
        assert.equal(await reserve(3), undefined);
        await query(
          "update mailbox_writes set changed=now()-interval '2 minutes' where workspace_id=$1 and touch=3",
          [wid],
        );
        response = 401;
        await run((await reserve(3))!);
        assert.equal(
          (await mail.preview(wid, cid, 3, "u", box.id))[0].status,
          "revoked",
        );
        const changed = (await reserve(4))!;
        await updateDraftTouches(wid, cid, lead.id, "u", {
          ...draft,
          touch4: draft.touch4 + provider,
        });
        await run(changed);
        assert.equal((await mail.preview(wid, cid, 4, "u", box.id)).length, 0);
        await bulkApproveLeads(wid, cid, [lead.id]);
        await run(changed);
        const last = (await reserve(4))!;
        await query(
          "insert into exclusions(workspace_id,type,value) values($1,'email','fiction@example.org')",
          [wid],
        );
        await run(last);
        assert.equal((await mail.preview(wid, cid, 1, "u", box.id)).length, 0);
        await query("delete from exclusions where workspace_id=$1", [wid]);
        const retry = (await reserve(4))!;
        await mail.disconnect(owner);
        await run(retry);
        assert.equal((await mail.boxes(wid, "u")).length, 0);
      }
      assert.equal(rotations, 2);
      assert.equal(urls.length, 8);
      assert.deepEqual(
        [...new Set(urls)],
        [
          "https://gmail.googleapis.com/gmail/v1/users/me/drafts",
          "https://graph.microsoft.com/v1.0/me/messages",
        ],
      );
      assert.equal((await getWorkspaceQuotaSnapshot(wid)).approvedCount, 1);
    },
  );
});
