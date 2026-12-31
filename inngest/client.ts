import { eventType, Inngest } from "inngest";
import { z } from "zod";

export const campaignResearchEventDataSchema = z.object({
  workspaceId: z.string().uuid(),
  campaignId: z.string().uuid(),
});

export const leadResearchEventDataSchema = z.object({
  workspaceId: z.string().uuid(),
  campaignId: z.string().uuid(),
  leadId: z.string().uuid(),
});

export const campaignResearchStarted = eventType("campaign/research.started", {
  schema: campaignResearchEventDataSchema,
});

export const leadResearchRequested = eventType("lead/research.requested", {
  schema: leadResearchEventDataSchema,
});

export const inngest = new Inngest({ id: "unscrib" });
