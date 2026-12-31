import { inngest, leadResearchRequested } from "@/inngest/client";
import { leadResearchEventDataSchema } from "@/lib/validators/research";
import {
  reserveResearch,
  getLeadForResearch,
  failResearch,
  recomputeCampaignResearchStatus,
  saveLeadDraftAndComplete,
} from "@/db/queries/leads";
import { draftSequenceForLead } from "@/lib/research/draft";
import { searchLeadContext } from "@/lib/research/tavily";
import { verifyPublicUrl } from "@/lib/research/verify-url";

export const researchAndDraftLead = inngest.createFunction(
  {
    id: "research-lead",
    triggers: [{ event: leadResearchRequested }],
    concurrency: { limit: 5 },
    retries: 2,
    idempotency: "event.data.run + '-' + event.data.leadId",
    onFailure: async ({ event, step }) => {
      const parsed = leadResearchEventDataSchema.safeParse(
        event.data.event.data,
      );
      if (!parsed.success) return;
      const { workspaceId, campaignId, leadId, run } = parsed.data;
      await step.run("mark-failed", async () => {
        await failResearch(workspaceId, campaignId, leadId, run);
        await recomputeCampaignResearchStatus(workspaceId, campaignId);
      });
    },
  },
  async ({ event, step }) => {
    const { workspaceId, campaignId, leadId, run } = event.data;
    const candidates = await step.run("web-search", async () => {
      const lead = await getLeadForResearch(workspaceId, leadId);
      if (
        !lead ||
        lead.campaignId !== campaignId ||
        lead.exclusionStatus !== "kept"
      )
        return null;
      if (
        !(await reserveResearch(workspaceId, campaignId, leadId, run, "search"))
      )
        return null;
      try {
        return (await searchLeadContext(lead)).results;
      } catch {
        // A search reservation is single use. Continue with no evidence rather
        // than charging for another search or leaving the lead in limbo.
        return [];
      }
    });
    if (candidates) {
      const source = await step.run("verify-source", async () => {
        for (const candidate of candidates) {
          const result = await verifyPublicUrl(
            candidate.url,
            candidate.snippet,
          );
          if (result) return { ...candidate, ...result };
        }
        return null;
      });
      const draft = await step.run("draft", async () => {
        const lead = await getLeadForResearch(workspaceId, leadId);
        if (!lead || lead.campaignId !== campaignId) return null;
        if (
          source &&
          !(await reserveResearch(
            workspaceId,
            campaignId,
            leadId,
            run,
            "draft",
          ))
        )
          return null;
        try {
          return await draftSequenceForLead({
            ...lead,
            lead,
            verifiedSource: source,
          });
        } catch {
          throw new Error(
            "Draft unavailable. Check OpenRouter quota and configuration.",
          );
        }
      });
      if (draft)
        await step.run("save", () =>
          saveLeadDraftAndComplete(workspaceId, campaignId, leadId, run, draft),
        );
    }
    await step.run("finish", async () => {
      await failResearch(workspaceId, campaignId, leadId, run);
      await recomputeCampaignResearchStatus(workspaceId, campaignId);
    });
    return { complete: true };
  },
);
