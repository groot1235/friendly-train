import { z } from "zod";

export const saveSmartleadKeySchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(10, "API key must be at least 10 characters.")
    .max(200, "API key must be 200 characters or fewer."),
});

export const pushToSmartleadSchema = z.object({
  campaignId: z.string().uuid("Invalid campaign ID."),
  smartleadCampaignId: z
    .string()
    .trim()
    .regex(/^[1-9]\d{0,15}$/, "Select a destination Smartlead campaign."),
});

export type SaveSmartleadKeyInput = z.infer<typeof saveSmartleadKeySchema>;
export type PushToSmartleadInput = z.infer<typeof pushToSmartleadSchema>;
