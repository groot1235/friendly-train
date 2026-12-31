import { z } from "zod";
export const campaignResearchEventDataSchema = z.object({
  workspaceId: z.uuid(),
  campaignId: z.uuid(),
  run: z.uuid(),
});
export const leadResearchEventDataSchema =
  campaignResearchEventDataSchema.extend({ leadId: z.uuid() });
export const draftSelection = z
  .object({
    claim: z.string().trim().min(20).max(180).nullable(),
    topic: z.string().trim().min(2).max(80),
    tone: z.enum(["direct", "gentle"]),
  })
  .strict();
