import { db } from "@/db";
import { workspaces } from "@/db/schema";
import { and, eq, isNull, inArray, sql } from "drizzle-orm";

export async function reserveCheckout(
  workspaceId: string,
  token: string,
  tier: "starter" | "pro" = "pro",
) {
  const [reserved] = await db
    .update(workspaces)
    .set({ checkoutToken: token, checkoutTier: tier })
    .where(
      and(
        eq(workspaces.id, workspaceId),
        isNull(workspaces.checkoutToken),
        inArray(workspaces.planStatus, ["trial", "canceled"]),
      ),
    )
    .returning({ id: workspaces.id });
  return !!reserved;
}
export async function saveCheckout(
  workspaceId: string,
  token: string,
  url: string,
) {
  await db
    .update(workspaces)
    .set({ checkoutUrl: url })
    .where(
      and(eq(workspaces.id, workspaceId), eq(workspaces.checkoutToken, token)),
    );
}
export async function billingTarget(workspaceId: string) {
  const [row] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  return row;
}
export async function applyBilling(
  workspaceId: string,
  revision: number,
  delivery: string,
  input: {
    subscription: string;
    customer: string;
    token: string | null;
    state: string;
    start: string | null;
    end: string | null;
    scheduled: boolean;
    tier: "starter" | "pro";
  },
) {
  const { rows } = await db.execute(
    sql`select apply_tier_billing(${workspaceId},${revision},${delivery},${input.subscription},${input.customer},${input.token},${input.state},${input.start},${input.end},${input.scheduled},${input.tier}) ok`,
  );
  if (!rows[0]?.ok)
    throw new Error("Billing state changed. Retry synchronization.");
}

// Operator-only correction for approvals whose timestamps predate the ledger.
// Compare the exact provider timestamp in PostgreSQL (including microseconds).
export async function resolveLegacyUsage(
  workspaceId: string,
  start: string,
  ids: string[],
) {
  const result = await db.execute(sql`with target as (
 select id,period_start from workspaces where id=${workspaceId} and reconcile_usage and plan_status='active'
 and period_start=${start}::timestamptz and now()>=period_start and now()<period_end for update
 ), selected as (
 select u.lead_id,t.period_start from approval_usage u join target t on t.id=u.workspace_id
 where u.kind='legacy' and u.lead_id=any(string_to_array(${ids.join(",")},',')::uuid[])
 ), valid as (
 select id from target where (select count(*) from selected)=${ids.length}
 ), assigned as (
 update approval_usage u set kind='paid',period_start=s.period_start from selected s,valid v
 where u.workspace_id=v.id and u.lead_id=s.lead_id returning u.lead_id
 )
 update workspaces w set reconcile_usage=false from valid v where w.id=v.id
 and (select count(*) from assigned)=${ids.length} returning w.id`);
  if (!result.rows.length) throw new Error("Legacy usage did not match");
}
