import { z } from "zod";
export const billingWorkspaceId = z.uuid();
export const subscriptionId = z.string().regex(/^[a-zA-Z0-9_-]{3,120}$/);
export const billingOperation = z.enum(["pause", "resume", "refresh"]);

export const reconciliationInput = z
  .object({
    workspaceId: z.uuid(),
    expectedPeriodStart: z.iso.datetime({ offset: true }),
    currentLeadIds: z.array(z.uuid()).max(1000),
    confirm: z.literal("reviewed-legacy-usage"),
  })
  .strict();

export const tierSchema = z.enum(["starter", "pro"]);
