import {tiersEnabled} from "@/lib/plans";
import { workspaceRead } from "@/db/queries/workspaces";
import { Suspense } from "react";
import { requireWorkspaceContext } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceQuotaSnapshot,
} from "@/db/queries/workspaces";
import { BillingPanel } from "@/components/billing/billing-panel";

async function BillingContent({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const { orgId, admin } = await requireWorkspaceContext();
  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
  const snapshot = await workspaceRead(getWorkspaceQuotaSnapshot(workspace.id));

  return (
    <BillingPanel
      tiers={tiersEnabled()} starter={workspace.tier==="starter"} admin={admin}
      providerState={workspace.billingState}
      label={snapshot.label}
      planStatus={snapshot.planStatus}
      monthlyQuota={snapshot.monthlyQuota}
      approvedCount={snapshot.approvedCount}
      hasCustomerId={Boolean(snapshot.dodoCustomerId)}
      hasSubscriptionId={Boolean(snapshot.dodoSubscriptionId)}
      checkoutSuccess={resolvedSearchParams.checkout === "success"}
    />
  );
}

export default function BillingSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <h1 className="text-base font-semibold tracking-tight text-neutral-900">
          Billing
        </h1>
      </header>
      <div className="mx-auto space-y-4 max-w-3xl pt-2 sm:pt-5">
        <p className="text-[13px] text-neutral-600">
          Manage your subscription and track approved leads.
        </p>
        <Suspense
          fallback={
            <div className="h-72 animate-pulse rounded-xl border border-border bg-card" />
          }
        >
          <BillingContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
