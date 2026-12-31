import {
  inngest,
  leadResearchEventDataSchema,
  leadResearchRequested,
} from "@/inngest/client";
import {
  addLeadApiCost,
  getLeadForResearch,
  markLeadResearchStatus,
  recomputeCampaignResearchStatus,
  saveLeadDraftAndComplete,
} from "@/db/queries/leads";
import { draftSequenceForLead } from "@/lib/research/draft";
import {
  searchLeadContext,
  type SearchCandidate,
} from "@/lib/research/tavily";
import { verifyPublicUrl } from "@/lib/research/verify-url";
import { logEvent } from "@/lib/logger";

const SOFT_COST_CAP_CENTS = 10;
const HARD_COST_CAP_CENTS = 20;

export const researchAndDraftLead = inngest.createFunction(
  {
    id: "research-lead",
    triggers: [{ event: leadResearchRequested }],
    concurrency: { limit: 5 },
    retries: 2,
    onFailure: async ({ event, step }) => {
      const parsed = leadResearchEventDataSchema.safeParse(
        event.data.event.data
      );
      if (!parsed.success) return;

      const { workspaceId, campaignId, leadId } = parsed.data;
      await step.run("mark-failed-on-failure", async () => {
        await markLeadResearchStatus(workspaceId, leadId, "failed");
        await recomputeCampaignResearchStatus(workspaceId, campaignId);
        logEvent("error", "lead.research.failed", {
          workspaceId,
          campaignId,
          leadId,
        });
      });
    },
  },
  async ({ event, step }) => {
    const { workspaceId, campaignId, leadId } = event.data;

    // 1. Check soft cost cap (10¢) before spending anything.
    const leadContext = await step.run("check-cost-cap", async () => {
      const lead = await getLeadForResearch(workspaceId, leadId);
      if (!lead || lead.exclusionStatus !== "kept") {
        return { proceed: false as const, reason: "not_eligible" };
      }

      if (lead.apiCostCents >= SOFT_COST_CAP_CENTS) {
        await markLeadResearchStatus(workspaceId, leadId, "failed");
        await recomputeCampaignResearchStatus(workspaceId, campaignId);
        logEvent("warn", "lead.research.cost_cap_hit", {
          workspaceId,
          campaignId,
          leadId,
          capType: "soft",
          apiCostCents: lead.apiCostCents,
        });
        return { proceed: false as const, reason: "soft_cost_cap" };
      }

      await markLeadResearchStatus(workspaceId, leadId, "researching");
      return {
        proceed: true as const,
        lead: {
          email: lead.email,
          firstName: lead.firstName,
          lastName: lead.lastName,
          company: lead.company,
          title: lead.title,
          website: lead.website,
          offer: lead.offer,
          icp: lead.icp,
          toneNotes: lead.toneNotes,
        },
      };
    });

    if (!leadContext.proceed) {
      return { status: "skipped", reason: leadContext.reason };
    }

    // 2. Run Tavily search and immediately record API cost.
    const candidates = await step.run("web-search", async () => {
      const searchResult = await searchLeadContext({
        company: leadContext.lead.company,
        website: leadContext.lead.website,
        firstName: leadContext.lead.firstName,
        lastName: leadContext.lead.lastName,
        title: leadContext.lead.title,
      });

      if (searchResult.estimatedCostCents > 0) {
        await addLeadApiCost(
          workspaceId,
          leadId,
          searchResult.estimatedCostCents
        );
      }

      return searchResult.results;
    });

    // 3. Verify up to 3 candidate URLs with SSRF protection.
    const verifiedSource = await step.run(
      "verify-url",
      async (): Promise<SearchCandidate | null> => {
        for (const candidate of candidates.slice(0, 3)) {
          const isValid = await verifyPublicUrl(candidate.url);
          if (isValid) {
            return candidate;
          }
        }
        return null;
      }
    );

    // 4. Check hard cost cap (20¢) before calling OpenAI.
    const draftResult = await step.run("draft-sequence", async () => {
      const currentLead = await getLeadForResearch(workspaceId, leadId);
      if (!currentLead || currentLead.apiCostCents >= HARD_COST_CAP_CENTS) {
        logEvent("warn", "lead.research.cost_cap_hit", {
          workspaceId,
          campaignId,
          leadId,
          capType: "hard",
          apiCostCents: currentLead?.apiCostCents ?? 0,
        });
        return { aborted: true as const };
      }

      const draft = await draftSequenceForLead({
        offer: leadContext.lead.offer,
        icp: leadContext.lead.icp,
        toneNotes: leadContext.lead.toneNotes,
        lead: {
          email: leadContext.lead.email,
          firstName: leadContext.lead.firstName,
          lastName: leadContext.lead.lastName,
          company: leadContext.lead.company,
          title: leadContext.lead.title,
          website: leadContext.lead.website,
        },
        verifiedSource,
      });

      return { aborted: false as const, draft };
    });

    if (draftResult.aborted) {
      await step.run("abort-hard-cost-cap", async () => {
        await markLeadResearchStatus(workspaceId, leadId, "failed");
        await recomputeCampaignResearchStatus(workspaceId, campaignId);
      });
      return { status: "aborted", reason: "hard_cost_cap" };
    }

    // 5. Persist draft, enforce no-source-no-claim invariant, advance campaign.
    await step.run("save-draft", async () => {
      const saved = await saveLeadDraftAndComplete(workspaceId, leadId, {
        claim: draftResult.draft.claim,
        sourceUrl: draftResult.draft.sourceUrl,
        sourceSnippet: draftResult.draft.sourceSnippet,
        touch1: draftResult.draft.touch1,
        touch2: draftResult.draft.touch2,
        touch3: draftResult.draft.touch3,
        touch4: draftResult.draft.touch4,
        extraApiCostCents: draftResult.draft.estimatedCostCents,
      });
      await recomputeCampaignResearchStatus(workspaceId, campaignId);
      logEvent("info", "lead.research.completed", {
        workspaceId,
        campaignId,
        leadId,
        hasSource: Boolean(verifiedSource),
        apiCostCents: saved?.apiCostCents ?? draftResult.draft.estimatedCostCents,
      });
    });

    return {
      status: verifiedSource ? "ready_for_review" : "no_source",
      sourceUrl: verifiedSource?.url ?? null,
    };
  }
);
