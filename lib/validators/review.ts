import { z } from "zod";

export const REJECTION_REASONS = [
  "wrong_icp",
  "weak_claim",
  "tone",
  "bad_source",
  "other",
] as const;

export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const REJECTION_REASON_LABELS: Record<RejectionReason, string> = {
  wrong_icp: "Wrong ICP",
  weak_claim: "Weak Claim",
  tone: "Tone",
  bad_source: "Bad Source",
  other: "Other",
};

export const reviewLeadActionSchema = z.object({
  campaignId: z.string().uuid("Invalid campaign ID."),
  leadId: z.string().uuid("Invalid lead ID."),
  decision: z.enum(["approved", "rejected", "needs_review"]),
  rejectionReason: z.enum(REJECTION_REASONS).nullable().optional(),
});

export const saveDraftEditsSchema = z.object({
  campaignId: z.string().uuid("Invalid campaign ID."),
  leadId: z.string().uuid("Invalid lead ID."),
  touch1: z.string().max(5000, "Touch 1 is too long."),
  touch2: z.string().max(5000, "Touch 2 is too long."),
  touch3: z.string().max(5000, "Touch 3 is too long."),
  touch4: z.string().max(5000, "Touch 4 is too long."),
});

export const bulkApproveSchema = z.object({
  campaignId: z.string().uuid("Invalid campaign ID."),
  leadIds: z
    .array(z.string().uuid("Invalid lead ID."))
    .min(1, "Select at least one lead to approve.")
    .max(500, "Bulk approve supports up to 500 leads at a time."),
});

export type ReviewLeadInput = z.infer<typeof reviewLeadActionSchema>;
export type SaveDraftEditsInput = z.infer<typeof saveDraftEditsSchema>;
export type BulkApproveInput = z.infer<typeof bulkApproveSchema>;
