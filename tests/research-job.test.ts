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
    readFileSync("inngest/functions/research-lead.ts", "utf8"),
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
    campaignId: data.campaignId,
    exclusionStatus: "kept",
    offer: "Review outreach drafts",
  };
  let searches = 0,
    saves = 0,
    reservations = 0;
  const imports: Record<string, unknown> = {
    "@/inngest/client": {
      inngest: {
        createFunction: (_config: unknown, handler: unknown) => handler,
      },
    },
    "@/lib/validators/research": {},
    "@/db/queries/leads": {
      getLeadForResearch: () => lead,
      reserveResearch: () => ++reservations === 1,
      saveLeadDraftAndComplete: (...args: unknown[]) => {
        if (++saves === 1) throw Error("temporary write failure");
        const draft = args[4] as DraftSequenceOutput;
        assert.equal(draft.claim, null);
        assert.equal(draft.sourceUrl, null);
        assert.equal(draft.sourceSnippet, null);
        assert.match(draft.touch1, /Review outreach drafts/);
      },
      failResearch: () => {},
      recomputeCampaignResearchStatus: () => {},
    },
    "@/lib/research/tavily": {
      searchLeadContext: () => {
        searches++;
        throw Error("offline");
      },
    },
    "@/lib/research/verify-url": {},
    "@/lib/research/draft": { draftSequenceForLead },
  };
  const fixture = {
    exports: {} as { researchAndDraftLead: (ctx: unknown) => Promise<unknown> },
  };
  runInNewContext(code, {
    module: fixture,
    require: (id: string) => imports[id],
  });
  const completed = new Map<string, unknown>();
  const step = {
    run: async (key: string, fn: () => Promise<unknown>) => {
      if (!completed.has(key)) completed.set(key, await fn());
      return completed.get(key);
    },
  };
  const run = () =>
    fixture.exports.researchAndDraftLead({ event: { data }, step });
  await assert.rejects(run, /temporary write failure/);
  await run();
  await run();
  assert.equal(searches, 1);
  assert.equal(reservations, 1);
  assert.equal(saves, 2);
});
