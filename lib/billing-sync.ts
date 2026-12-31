import { applyBilling, billingTarget } from "@/db/queries/billing";
import { getDodoClient, PLAN_MONTHLY_PRICE_CENTS } from "./dodo";
import { billingWorkspaceId, subscriptionId } from "./validators/billing";
import type { Subscription } from "dodopayments/resources/subscriptions";
import type { PaymentListResponse } from "dodopayments/resources/payments";

export function paidPeriod(s: Subscription, payments: PaymentListResponse[]) {
  const start = Date.parse(s.previous_billing_date),
    end = Date.parse(s.next_billing_date);
  if (!(start < end)) return null;
  for (const p of payments) {
    if (
      p.status !== "succeeded" ||
      p.customer.customer_id !== s.customer.customer_id ||
      p.refund_status === "full" ||
      (p.dispute_status &&
        !["dispute_won", "dispute_cancelled"].includes(p.dispute_status))
    )
      continue;
    const period = p.service_periods?.find(
      (x) =>
        x.subscription_id === s.subscription_id &&
        Number(x.proration_factor) === 1 &&
        Date.parse(x.starts_at) === start &&
        Date.parse(x.ends_at) === end,
    );
    if (period)
      return { start: s.previous_billing_date, end: s.next_billing_date };
  }
  return null;
}

export async function synchronizeBilling(
  id: string,
  delivery: string,
  expectedWorkspace?: string,
) {
  const client = getDodoClient();
  const subId = subscriptionId.parse(id);
  // Read revision before the authoritative GET to reject concurrent stale responses.
  const target =
    expectedWorkspace ??
    (await client.subscriptions.retrieve(subId)).metadata?.workspaceId;
  const wid = billingWorkspaceId.parse(target);
  const w = await billingTarget(wid);
  if (!w) throw new Error("Unknown billing account");
  const s = await client.subscriptions.retrieve(subId);
  if (
    s.subscription_id !== subId ||
    !process.env.DODO_PAYMENTS_PRODUCT_ID ||
    s.product_id !== process.env.DODO_PAYMENTS_PRODUCT_ID ||
    s.quantity !== 1 ||
    s.currency !== "USD" ||
    s.recurring_pre_tax_amount !== PLAN_MONTHLY_PRICE_CENTS ||
    s.payment_frequency_interval !== "Month" ||
    s.payment_frequency_count !== 1 ||
    s.on_demand ||
    s.trial_period_days ||
    (s.metadata?.workspaceId && s.metadata.workspaceId !== wid) ||
    (s.metadata?.clerkOrgId && s.metadata.clerkOrgId !== w.clerkOrgId)
  )
    throw new Error("Unexpected billing configuration");
  const token = String(s.metadata?.checkoutToken ?? "");
  if (
    w.dodoSubscriptionId !== subId &&
    (!w.checkoutToken || w.checkoutToken !== token)
  ) {
    if (
      w.dodoSubscriptionId &&
      ["expired", "cancelled", "failed"].includes(s.status)
    )
      return;
    throw new Error("Unlinked subscription");
  }
  const scheduled = s.cancel_at_next_billing_date;
  const active =
    s.status === "active" ||
    (s.status === "cancelled" &&
      scheduled &&
      Date.parse(s.next_billing_date) > Date.now());
  const period = active
    ? paidPeriod(
        s,
        (
          await client.payments.list({
            subscription_id: subId,
            status: "succeeded",
            page_size: 20,
          })
        ).items,
      )
    : null;
  await applyBilling(wid, w.billingRevision, delivery, {
    subscription: subId,
    customer: s.customer.customer_id,
    token,
    state: active ? (period ? "active" : "pending") : s.status,
    start: period?.start ?? null,
    end: period?.end ?? null,
    scheduled,
  });
}

export async function refreshBilling(workspaceId: string) {
  const w = await billingTarget(workspaceId);
  if (w.checkoutToken) {
    const page = await getDodoClient().subscriptions.list({
      q: w.checkoutToken,
      product_id: process.env.DODO_PAYMENTS_PRODUCT_ID,
    });
    const match = page.items.find(
      (x) => x.metadata?.checkoutToken === w.checkoutToken,
    );
    if (match)
      return synchronizeBilling(
        match.subscription_id,
        crypto.randomUUID(),
        workspaceId,
      );
  }
  if (!w.dodoSubscriptionId) throw new Error("No subscription yet");
  await synchronizeBilling(
    w.dodoSubscriptionId,
    crypto.randomUUID(),
    workspaceId,
  );
}
