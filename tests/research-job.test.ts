import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { runInNewContext } from "node:vm";
import {
  draftSequenceForLead,
  type DraftSequenceOutput,
} from "@/lib/research/draft";

test("search outage yields a plain draft and retry replays only the unfinished save", async () => {
  // Load the production handler with a closed set of local imports.
  const { code } = transformSync(
    readFileSync("src/trigger/research.ts", "utf8"),
    {
      loader: "ts",
      format: "cjs",
    },
  );
  const data = {
    workspaceId: "workspace",
    campaignId: "campaign",
    leadId: "lead",
    run: "run",
  };
  const lead = {
    researchRun: "",
    campaignId: data.campaignId,
    researchStatus: "pending",
    exclusionStatus: "kept",
    offer: "Review outreach drafts",
  };
  let searches = 0,
    saves = 0,
    reservations = 0;
  type Item = { payload: typeof data; options: { idempotencyKey: string } };
  const batches: Item[][] = [];
  const imports: Record<string, unknown> = {
    "@trigger.dev/sdk": {
      schemaTask: (config: object) => ({
        ...config,
        batchTrigger: (items: Item[]) => batches.push(items),
      }),
      retry: {
        onThrow: async (fn: () => Promise<unknown>) => {
          try {
            return await fn();
          } catch {
            return fn();
          }
        },
      },
    },
    "@/lib/validators/research": {},
    "@/db/queries/leads": {
      updateCampaignStatus: () => {},
      getPendingKeptLeadsForCampaign: () =>
        Array.from({ length: 201 }, (_, i) => ({
          id: String(i),
          researchRun: data.run,
          researchStatus: "pending",
        })),
      getLeadForResearch: () => lead,
      reserveResearch: () => ++reservations === 1,
      saveLeadDraftAndComplete: (...args: unknown[]) => {
        if (++saves === 1) throw Error("temporary write failure");
        const draft = args[4] as DraftSequenceOutput;
        assert.equal(draft.claim, null);
        assert.equal(draft.sourceUrl, null);
        assert.equal(draft.sourceSnippet, null);
        lead.researchStatus = "no_source";
        assert.match(draft.touch1, /outreach/i);
      },
      failResearch: () => {},
      recomputeCampaignResearchStatus: () => {},
    },
    "@/lib/research/tavily": {
      searchLeadContext: async () => {
        searches++;
        throw Error("offline");
      },
    },
    "@/lib/research/verify-url": {},
    "@/lib/research/draft": { draftSequenceForLead },
    "@/lib/logger": { logEvent: () => {} },
  };
  type Task = {
    run: (payload: typeof data) => Promise<unknown>;
    queue: { concurrencyLimit: number };
    retry: { maxAttempts: number };
  };
  const fixture = { exports: {} as Record<string, Task> };
  runInNewContext(code, {
    module: fixture,
    process: {
      env: { TAVILY_API_KEY: "fixture", OPENROUTER_API_KEY: "fixture" },
    },
    require: (id: string) => imports[id],
  });
  const { startCampaignResearch, researchLead } = fixture.exports;
  assert.equal(researchLead.queue.concurrencyLimit, 5);
  assert.equal(researchLead.retry.maxAttempts, 3);
  await startCampaignResearch.run(data);
  assert.deepEqual(
    batches.map((batch) => batch.length),
    [100, 100, 1],
  );
  const keys = batches.flat().map((item) => item.options.idempotencyKey);
  assert.equal(new Set(keys).size, 201);
  await startCampaignResearch.run(data);
  assert.deepEqual(
    batches
      .slice(3)
      .flat()
      .map((item) => item.options.idempotencyKey),
    keys,
  );
  await researchLead.run({ ...data, campaignId: "wrong" });
  assert.equal(reservations, 0);
  await researchLead.run(data);
  await researchLead.run(data);
  assert.equal(searches, 1);
  assert.equal(reservations, 1);
  assert.equal(saves, 2);
  lead.researchStatus = "researching";
  lead.researchRun = data.run;
  await assert.rejects(
    researchLead.run(data),
    /Interrupted research reservation/,
  );
  assert.equal(searches, 1);
  lead.researchStatus = "failed";
  await researchLead.run(data);
  assert.equal(reservations, 2);
  assert.equal(searches, 1);
});
