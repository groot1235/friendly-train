import {
  campaignResearchStarted,
  inngest,
  leadResearchRequested,
} from "@/inngest/client";
import {
  getPendingKeptLeadsForCampaign,
  recomputeCampaignResearchStatus,
  updateCampaignStatus,
} from "@/db/queries/leads";

const SEND_EVENT_CHUNK_SIZE = 100;

export const startCampaignResearch = inngest.createFunction(
  {
    id: "start-campaign-research",
    idempotency: "event.data.run",
    triggers: [{ event: campaignResearchStarted }],
  },
  async ({ event, step }) => {
    const { workspaceId, campaignId } = event.data;

    await step.run("mark-campaign-researching", async () => {
      await updateCampaignStatus(workspaceId, campaignId, "researching");
    });

    const leadIds = await step.run("load-pending-kept-leads", async () => {
      const rows = await getPendingKeptLeadsForCampaign(
        workspaceId,
        campaignId,
      );
      return rows.map((row) => row.id);
    });

    if (leadIds.length === 0) {
      await step.run("mark-campaign-ready-empty", async () => {
        await recomputeCampaignResearchStatus(workspaceId, campaignId);
      });
      return { queuedCount: 0, status: "ready" };
    }

    for (let i = 0; i < leadIds.length; i += SEND_EVENT_CHUNK_SIZE) {
      const chunk = leadIds.slice(i, i + SEND_EVENT_CHUNK_SIZE);
      await step.sendEvent(
        `fan-out-leads-${i}`,
        chunk.map((leadId) =>
          leadResearchRequested.create({
            workspaceId,
            campaignId,
            leadId,
            run: event.data.run,
          }),
        ),
      );
    }

    return { queuedCount: leadIds.length, status: "researching" };
  },
);
