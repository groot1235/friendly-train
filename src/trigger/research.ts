import { retry, schemaTask } from "@trigger.dev/sdk";
import {
  campaignResearchEventDataSchema,
  leadResearchEventDataSchema,
} from "@/lib/validators/research";
import {
  getPendingKeptLeadsForCampaign,
  updateCampaignStatus,
  getLeadForResearch,
  reserveResearch,
  failResearch,
  saveLeadDraftAndComplete,
  recomputeCampaignResearchStatus,
} from "@/db/queries/leads";
import { searchLeadContext } from "@/lib/research/tavily";
import { verifyPublicUrl } from "@/lib/research/verify-url";
import { draftSequenceForLead } from "@/lib/research/draft";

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
  await recomputeCampaignResearchStatus(workspaceId, campaignId);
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
          (r) => r.results,
          () => [],
        );
        let verifiedSource = null;
        for (const candidate of candidates) {
          const result = await verifyPublicUrl(
            candidate.url,
            candidate.snippet,
          );
          if (result) {
            verifiedSource = { ...candidate, ...result };
            break;
          }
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
    await recomputeCampaignResearchStatus(workspaceId, campaignId);
  },
});

export const startCampaignResearch = schemaTask({
  id: "start-campaign-research",
  schema: campaignResearchEventDataSchema,
  retry: retries,
  run: async (payload) => {
    const { workspaceId, campaignId, run } = payload;
    if (
      !process.env.TAVILY_API_KEY?.trim() ||
      !process.env.OPENROUTER_API_KEY?.trim()
    )
      throw new Error("Research worker credentials missing");
    const leads = await getPendingKeptLeadsForCampaign(workspaceId, campaignId);
    if (!leads.length) {
      await recomputeCampaignResearchStatus(workspaceId, campaignId);
      return { queuedCount: 0 };
    }
    await updateCampaignStatus(workspaceId, campaignId, "researching");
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
