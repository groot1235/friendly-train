import { workspaceRead } from "@/db/queries/workspaces";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireWorkspaceContext } from "@/lib/auth";
import {
  getWorkspaceQuotaSnapshot,
  getOrCreateWorkspaceByClerkOrgId,
} from "@/db/queries/workspaces";
import { getCampaignById } from "@/db/queries/campaigns";
import { listReviewLeadsForCampaign } from "@/db/queries/review";
import { campaignIdSchema } from "@/lib/validators/campaigns";
import {
  ReviewQueue,
  type ReviewQueueLead,
} from "@/components/review/review-queue";

async function ReviewQueueContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsedId = campaignIdSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const { orgId } = await requireWorkspaceContext();
  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

  const campaign = await workspaceRead(
    getCampaignById(workspace.id, parsedId.data),
  );
  if (!campaign) {
    notFound();
  }

  const [rows, quota] = await workspaceRead(
    Promise.all([
      listReviewLeadsForCampaign(workspace.id, campaign.id),
      getWorkspaceQuotaSnapshot(workspace.id),
    ]),
  );

  const initialLeads: ReviewQueueLead[] = rows.map((row) => ({
    id: row.id,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    company: row.company,
    title: row.title,
    website: row.website,
    researchStatus: row.researchStatus,
    reviewStatus: row.reviewStatus,
    rejectionReason: row.rejectionReason,
    apiCostCents: row.apiCostCents,
    claim: row.claim ?? null,
    sourceUrl: row.sourceUrl ?? null,
    sourceSnippet: row.sourceSnippet ?? null,
    touch1: row.touch1 ?? "",
    touch2: row.touch2 ?? "",
    touch3: row.touch3 ?? "",
    touch4: row.touch4 ?? "",
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
  }));

  return (
    <ReviewQueue
      campaignId={campaign.id}
      campaignName={campaign.name}
      quotaLabel={quota.label}
      initialLeads={initialLeads}
    />
  );
}

export default function CampaignReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-md bg-muted" />
          <div className="h-16 w-full animate-pulse rounded-xl bg-card" />
          <div className="h-[460px] w-full animate-pulse rounded-xl bg-card" />
        </div>
      }
    >
      <ReviewQueueContent params={params} />
    </Suspense>
  );
}
