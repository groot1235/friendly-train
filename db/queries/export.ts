import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, drafts, leads } from "@/db/schema";

export async function listExportRowsForCampaign(
  workspaceId: string,
  campaignId: string
) {
  return db
    .select({
      email: leads.email,
      firstName: leads.firstName,
      lastName: leads.lastName,
      company: leads.company,
      title: leads.title,
      website: leads.website,
      exclusionStatus: leads.exclusionStatus,
      exclusionReason: leads.exclusionReason,
      researchStatus: leads.researchStatus,
      reviewStatus: leads.reviewStatus,
      rejectionReason: leads.rejectionReason,
      apiCostCents: leads.apiCostCents,
      pushedToSmartleadAt: leads.pushedToSmartleadAt,
      claim: drafts.claim,
      sourceUrl: drafts.sourceUrl,
      sourceSnippet: drafts.sourceSnippet,
      touch1: drafts.touch1,
      touch2: drafts.touch2,
      touch3: drafts.touch3,
      touch4: drafts.touch4,
    })
    .from(leads)
    .leftJoin(
      drafts,
      and(eq(drafts.leadId, leads.id), eq(drafts.workspaceId, workspaceId))
    )
    .where(
      and(eq(leads.workspaceId, workspaceId), eq(leads.campaignId, campaignId))
    )
    .orderBy(asc(leads.createdAt));
}

export async function listUnpushedApprovedLeads(
  workspaceId: string,
  campaignId: string
) {
  return db
    .select({
      id: leads.id,
      email: leads.email,
      firstName: leads.firstName,
      lastName: leads.lastName,
      company: leads.company,
      website: leads.website,
      title: leads.title,
      claim: drafts.claim,
      sourceUrl: drafts.sourceUrl,
      touch1: drafts.touch1,
      touch2: drafts.touch2,
      touch3: drafts.touch3,
      touch4: drafts.touch4,
    })
    .from(leads)
    .leftJoin(
      drafts,
      and(eq(drafts.leadId, leads.id), eq(drafts.workspaceId, workspaceId))
    )
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.exclusionStatus, "kept"),
        eq(leads.reviewStatus, "approved"),
        isNull(leads.pushedToSmartleadAt)
      )
    )
    .orderBy(asc(leads.createdAt));
}

export async function markLeadsPushedToSmartlead(
  workspaceId: string,
  campaignId: string,
  leadIds: string[],
  smartleadCampaignId: string
) {
  if (leadIds.length > 0) {
    await db
      .update(leads)
      .set({
        pushedToSmartleadAt: new Date(),
      })
      .where(
        and(
          eq(leads.workspaceId, workspaceId),
          eq(leads.campaignId, campaignId),
          eq(leads.reviewStatus, "approved"),
          inArray(leads.id, leadIds)
        )
      );
  }

  await db
    .update(campaigns)
    .set({
      smartleadCampaignId,
      status: "pushed",
    })
    .where(
      and(eq(campaigns.workspaceId, workspaceId), eq(campaigns.id, campaignId))
    );
}

export async function getCampaignExportSummary(
  workspaceId: string,
  campaignId: string
) {
  const [campaignRow] = await db
    .select({
      smartleadCampaignId: campaigns.smartleadCampaignId,
    })
    .from(campaigns)
    .where(
      and(eq(campaigns.workspaceId, workspaceId), eq(campaigns.id, campaignId))
    )
    .limit(1);

  const [counts] = await db
    .select({
      totalRows: sql<number>`count(*)::int`,
      approvedCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.reviewStatus} = 'approved')::int`,
      pushedCount: sql<number>`count(*) filter (where ${leads.pushedToSmartleadAt} is not null)::int`,
      unpushedApprovedCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.reviewStatus} = 'approved' and ${leads.pushedToSmartleadAt} is null)::int`,
    })
    .from(leads)
    .where(
      and(eq(leads.workspaceId, workspaceId), eq(leads.campaignId, campaignId))
    );

  return {
    totalRows: counts?.totalRows ?? 0,
    approvedCount: counts?.approvedCount ?? 0,
    pushedCount: counts?.pushedCount ?? 0,
    unpushedApprovedCount: counts?.unpushedApprovedCount ?? 0,
    smartleadCampaignId: campaignRow?.smartleadCampaignId ?? null,
  };
}
