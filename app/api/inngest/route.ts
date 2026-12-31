import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { startCampaignResearch } from "@/inngest/functions/start-campaign-research";
import { researchAndDraftLead } from "@/inngest/functions/research-lead";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [startCampaignResearch, researchAndDraftLead],
});
