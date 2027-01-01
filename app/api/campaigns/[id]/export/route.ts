import { NextResponse } from "next/server";
import Papa from "papaparse";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import { getCampaignById } from "@/db/queries/campaigns";
import { listExportRowsForCampaign } from "@/db/queries/export";
import { campaignIdSchema } from "@/lib/validators/campaigns";

function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/^(?:[\t\r\n]|[\s\u0000-\u001f]*[=+\-@＝＋－＠])/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function slugifyFilename(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "campaign";
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    // Explicit data ownership invariant:
    // CSV export stays unlocked forever regardless of planStatus (trial/active/paused/canceled).
    const { id } = await context.params;
    const parsedId = campaignIdSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json(
        { error: "Invalid campaign ID." },
        { status: 400 },
      );
    }

    const campaign = await getCampaignById(workspace.id, parsedId.data);
    if (!campaign) {
      return NextResponse.json(
        { error: "Campaign not found." },
        { status: 404 },
      );
    }

    const rows = await listExportRowsForCampaign(workspace.id, campaign.id);

    const approved = new URL(_req.url).searchParams.get("approved") === "1";
    const formatted = rows
      .filter((row) => !approved || row.eligible)
      .map((row) => ({
        campaign_id: campaign.id,
        campaign_name: sanitizeCsvCell(campaign.name),
        offer: sanitizeCsvCell(campaign.offer),
        icp: sanitizeCsvCell(campaign.icp),
        tone_notes: sanitizeCsvCell(campaign.toneNotes),
        campaign_status: campaign.status,
        lead_id: row.id,
        original_row: JSON.stringify(row.raw),
        created_at: row.created.toISOString(),
        source_verified_at: row.verified?.toISOString(),
        edited_at: row.edited?.toISOString(),
        smartlead_campaign: sanitizeCsvCell(
          row.destination ?? campaign.smartleadCampaignId,
        ),
        email: sanitizeCsvCell(
          row.email.startsWith("__invalid_row_") ? "" : row.email,
        ),
        first_name: sanitizeCsvCell(row.firstName),
        last_name: sanitizeCsvCell(row.lastName),
        company: sanitizeCsvCell(row.company),
        title: sanitizeCsvCell(row.title),
        website: sanitizeCsvCell(row.website),
        exclusion_status: sanitizeCsvCell(row.exclusionStatus),
        exclusion_reason: sanitizeCsvCell(row.exclusionReason),
        research_status: sanitizeCsvCell(row.researchStatus),
        review_status: sanitizeCsvCell(row.reviewStatus),
        rejection_reason: sanitizeCsvCell(row.rejectionReason),
        claim: sanitizeCsvCell(row.claim),
        source_url: sanitizeCsvCell(row.sourceUrl),
        source_snippet: sanitizeCsvCell(row.sourceSnippet),
        touch_1: sanitizeCsvCell(row.touch1),
        touch_2: sanitizeCsvCell(row.touch2),
        touch_3: sanitizeCsvCell(row.touch3),
        touch_4: sanitizeCsvCell(row.touch4),
        api_cost_cents: sanitizeCsvCell(row.apiCostCents),
        pushed_to_smartlead_at: sanitizeCsvCell(
          row.pushedToSmartleadAt ? row.pushedToSmartleadAt.toISOString() : "",
        ),
      }));

    const csv = Papa.unparse(
      approved
        ? formatted.map(
            ({
              email,
              first_name,
              last_name,
              company,
              touch_1,
              touch_2,
              touch_3,
              touch_4,
            }) => ({
              email,
              first_name,
              last_name,
              company,
              touch_1,
              touch_2,
              touch_3,
              touch_4,
            }),
          )
        : formatted,
    );
    const filename = `unscrib-${approved ? "approved-" : ""}${slugifyFilename(campaign.name)}.csv`;

    return new NextResponse("\uFEFF" + csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { error: "Could not export campaign CSV." },
      { status: 500 },
    );
  }
}
