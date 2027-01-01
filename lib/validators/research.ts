import { z } from "zod";
export const campaignResearchEventDataSchema = z.object({
  workspaceId: z.uuid(),
  campaignId: z.uuid(),
  run: z.uuid(),
});
export const leadResearchEventDataSchema =
  campaignResearchEventDataSchema.extend({ leadId: z.uuid() });
export const draftSelection = z.object({
  claim: z.string().trim().min(20).max(220).nullable(),
  angle: z.enum(["example", "ownership"]).optional(),
  tone: z.enum(["direct", "gentle"]).optional(),
});
