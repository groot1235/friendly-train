import { relevance } from "@/lib/research/relevance";
import { retry, schemaTask } from "@trigger.dev/sdk";
import {
  campaignResearchEventDataSchema,
  leadResearchEventDataSchema,
} from "@/lib/validators/research";
import {
  getPendingKeptLeadsForCampaign,
  abandonQueued,
  getLeadForResearch,
  reserveResearch,
  failResearch,
  saveLeadDraftAndComplete,
  recomputeCampaignResearchStatus,
} from "@/db/queries/leads";
import { searchLeadContext } from "@/lib/research/tavily";
import { verifyPublicUrlWithReason } from "@/lib/research/verify-url";
import { draftSequenceForLead } from "@/lib/research/draft";
import { logEvent } from "@/lib/logger";

const retries = {
  maxAttempts: 3,
  minTimeoutInMs: 1000,
  maxTimeoutInMs: 10000,
  factor: 2,
};

async function markFailed(payload: unknown) {
  const parsed = leadResearchEventDataSchema.safeParse(payload);
  if (!parsed.success) return;
  const { workspaceId, campaignId, leadId, run } = parsed.data;
  await failResearch(workspaceId, campaignId, leadId, run);
  await recomputeCampaignResearchStatus(workspaceId, campaignId, run);
}

export const researchLead = schemaTask({
  id: "research-lead",
  schema: leadResearchEventDataSchema,
  queue: { concurrencyLimit: 5 },
  retry: retries,
  maxDuration: 300,
  onFailure: async ({ payload }) => markFailed(payload),
  onCancel: async ({ payload }) => markFailed(payload),
  run: async ({ workspaceId, campaignId, leadId, run }) => {
    const lead = await getLeadForResearch(workspaceId, leadId);
    if (
      !lead ||
      lead.campaignId !== campaignId ||
      lead.exclusionStatus !== "kept"
    )
      return;
    if (lead.researchStatus === "researching" && lead.researchRun === run) {
      // A previous worker stopped after reserving a provider call. Never bill it twice.
      throw new Error("Interrupted research reservation");
    }
    if (lead.researchStatus === "pending" || lead.researchStatus === "failed") {
      if (
        !process.env.TAVILY_API_KEY?.trim() ||
        !process.env.OPENROUTER_API_KEY?.trim()
      )
        throw new Error("Research worker credentials missing");
      const ids = [workspaceId, campaignId, leadId, run] as const;
      if (await reserveResearch(...ids, "search")) {
        const candidates = await searchLeadContext(lead).then(
          (r) => {
            logEvent("info", "tavily.search.completed", {
              campaignId,
              leadId,
              candidateCount: r.results.length,
            });
            return r.results;
          },
          () => {
            logEvent("warn", "tavily.search.failed", {
              campaignId,
              leadId,
            });
            return [];
          },
        );
        let verifiedSource = null;
        let best = 0;
        for (let i = 0; i < candidates.length; i++) {
          const candidate = candidates[i];
          const outcome = await verifyPublicUrlWithReason(
            candidate.url,
            candidate.snippet,
            (snippet, url) =>
              relevance({ lead, ...lead }, { ...candidate, snippet, url }),
          );
          if (outcome.result) {
            const verified = { ...candidate, ...outcome.result };
            const score = relevance({ ...lead, lead }, verified);
            if (score > best) {
              best = score;
              verifiedSource = verified;
            }
            logEvent("info", "verify_url.accepted", {
              campaignId,
              leadId,
              candidateIndex: i,
            });
            continue;
          }
          logEvent("info", "verify_url.rejected", {
            campaignId,
            leadId,
            candidateIndex: i,
            reason: outcome.reason ?? "unknown",
          });
        }
        if (!verifiedSource) {
          logEvent("info", "research.no_source", {
            campaignId,
            leadId,
            candidateCount: candidates.length,
          });
        }
        if (!verifiedSource || (await reserveResearch(...ids, "draft"))) {
          const draft = await draftSequenceForLead({
            ...lead,
            lead,
            verifiedSource,
          }).catch(() => {
            throw new Error("Draft provider unavailable");
          });
          // Retry the idempotent write in memory without repeating provider calls.
          await retry.onThrow(
            () => saveLeadDraftAndComplete(...ids, draft),
            retries,
          );
        }
      }
    }
    await recomputeCampaignResearchStatus(workspaceId, campaignId, run);
  },
});

export const startCampaignResearch = schemaTask({
  id: "start-campaign-research",
  schema: campaignResearchEventDataSchema,
  retry: retries,
  onFailure: async ({ payload: p }) => {
    await abandonQueued(p.workspaceId, p.campaignId, p.run);
  },
  onCancel: async ({ payload: p }) => {
    await abandonQueued(p.workspaceId, p.campaignId, p.run);
  },
  run: async (payload) => {
    const { workspaceId, campaignId, run } = payload;
    if (
      !process.env.TAVILY_API_KEY?.trim() ||
      !process.env.OPENROUTER_API_KEY?.trim()
    )
      throw new Error("Research worker credentials missing");
    const leads = (
      await getPendingKeptLeadsForCampaign(workspaceId, campaignId)
    ).filter((l) => l.researchRun === run && l.researchStatus === "pending");
    if (!leads.length) {
      await recomputeCampaignResearchStatus(workspaceId, campaignId, run);
      return { queuedCount: 0 };
    }

    for (let i = 0; i < leads.length; i += 100) {
      await researchLead.batchTrigger(
        leads.slice(i, i + 100).map(({ id: leadId }) => ({
          payload: { ...payload, leadId },
          options: { idempotencyKey: run + "-" + leadId },
        })),
      );
    }
    return { queuedCount: leads.length };
  },
});
