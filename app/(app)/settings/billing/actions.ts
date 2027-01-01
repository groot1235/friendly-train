"use server";

import { revalidatePath } from "next/cache";
import { reserveCheckout, saveCheckout } from "@/db/queries/billing";
import { refreshBilling } from "@/lib/billing-sync";
import { checkoutProduct } from "@/lib/plans";
import { enforceSeats } from "@/lib/seats";
import { tierSchema, billingOperation } from "@/lib/validators/billing";
import { currentUser } from "@clerk/nextjs/server";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceQuotaSnapshot,
} from "@/db/queries/workspaces";
import {
  validateProduct,
  getDodoClient,
  cancelDodoSubscription,
  createCustomerPortalSession,
  createSubscriptionCheckout,
} from "@/lib/dodo";

export type StartCheckoutResult =
  { ok: true; checkoutUrl: string } | { ok: false; error: string };

export type CancelSubscriptionResult =
  { ok: true; cancelAtPeriodEnd: true } | { ok: false; error: string };

export type OpenPortalResult =
  { ok: true; portalUrl: string } | { ok: false; error: string };

function getAppBaseUrl(): string {
  const url = new URL(
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  );
  if (
    url.protocol !== "https:" &&
    (process.env.NODE_ENV === "production" || url.hostname !== "localhost")
  )
    throw new Error("Invalid app URL");
  return url.origin;
}

export async function startCheckoutAction(
  input: unknown = "pro",
): Promise<StartCheckoutResult> {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
      adminOnly: true,
    });
    const tier = tierSchema.parse(input);
    const productId = checkoutProduct(tier);
    if (
      !productId ||
      (!process.env.DODO_PAYMENTS_WEBHOOK_SECRET &&
        !process.env.DODO_PAYMENTS_WEBHOOK_KEY)
    ) {
      return {
        ok: false,
        error: "Billing setup is incomplete. Please contact support.",
      };
    }

    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
    if (workspace.checkoutToken && (workspace.checkoutTier ?? "pro") !== tier)
      return {
        ok: false,
        error: "Another plan checkout is pending. Contact support.",
      };
    try {
      await enforceSeats(orgId, tier);
    } catch {
      return {
        ok: false,
        error: "Check seat usage and pending invitations before checkout.",
      };
    }
    if (workspace.checkoutUrl)
      return { ok: true, checkoutUrl: workspace.checkoutUrl };
    if (
      workspace.checkoutToken ||
      !["trial", "canceled"].includes(workspace.planStatus)
    )
      return {
        ok: false,
        error:
          "Checkout already started or subscription exists. Refresh billing.",
      };
    const user = await currentUser();
    const customerEmail =
      user?.primaryEmailAddress?.emailAddress ??
      user?.emailAddresses[0]?.emailAddress;

    const returnUrl = `${getAppBaseUrl()}/settings/billing?checkout=success`;
    await validateProduct(productId, tier);
    const checkoutToken = crypto.randomUUID();
    if (!(await reserveCheckout(workspace.id, checkoutToken, tier)))
      return { ok: false, error: "Checkout already started. Refresh billing." };
    const { checkoutUrl } = await createSubscriptionCheckout({
      checkoutToken,
      customerId: workspace.dodoCustomerId,
      productId,
      workspaceId: workspace.id,
      clerkOrgId: orgId,
      returnUrl,
      customerEmail,
    });

    await saveCheckout(workspace.id, checkoutToken, checkoutUrl);
    return { ok: true, checkoutUrl };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not start checkout session.",
    };
  }
}

export async function cancelSubscriptionAction(): Promise<CancelSubscriptionResult> {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
      adminOnly: true,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
    const snapshot = await getWorkspaceQuotaSnapshot(workspace.id);

    if (!snapshot.dodoSubscriptionId) {
      return { ok: false, error: "No active Dodo subscription found." };
    }

    // Schedules cancellation at period end so the customer keeps paid days.
    // The Dodo webhook (`subscription.cancelled` / `subscription.expired`) flips planStatus.
    await cancelDodoSubscription(snapshot.dodoSubscriptionId);

    await refreshBilling(workspace.id);
    revalidatePath("/", "layout");
    revalidatePath("/dashboard");

    return { ok: true, cancelAtPeriodEnd: true };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not cancel subscription. Please try again.",
    };
  }
}

export async function openBillingPortalAction(): Promise<OpenPortalResult> {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
      adminOnly: true,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
    const snapshot = await getWorkspaceQuotaSnapshot(workspace.id);

    if (!snapshot.dodoCustomerId) {
      return {
        ok: false,
        error:
          "No billing portal customer record exists for this workspace yet.",
      };
    }

    const returnUrl = `${getAppBaseUrl()}/settings/billing`;
    const { portalUrl } = await createCustomerPortalSession(
      snapshot.dodoCustomerId,
      returnUrl,
    );

    return { ok: true, portalUrl };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not open Dodo billing portal.",
    };
  }
}

export async function manageBillingAction(
  operation: "pause" | "resume" | "refresh",
) {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
      adminOnly: true,
    });
    const w = await getOrCreateWorkspaceByClerkOrgId(orgId);
    const action = billingOperation.parse(operation);
    if (action !== "refresh") {
      if (
        !w.dodoSubscriptionId ||
        (action === "resume"
          ? w.billingState !== "paused"
          : w.billingState !== "active")
      )
        return {
          ok: false as const,
          error: "Refresh billing before changing this subscription.",
        };
      await getDodoClient().subscriptions.update(w.dodoSubscriptionId, {
        status: action === "pause" ? "paused" : "active",
      });
    }
    await refreshBilling(w.id);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch {
    return {
      ok: false as const,
      error:
        "Unable to verify the subscription. Check Dodo billing before retrying.",
    };
  }
}
