"use server";

import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceQuotaSnapshot,
} from "@/db/queries/workspaces";
import {
  cancelDodoSubscription,
  createCustomerPortalSession,
  createSubscriptionCheckout,
} from "@/lib/dodo";

export type StartCheckoutResult =
  | { ok: true; checkoutUrl: string }
  | { ok: false; error: string };

export type CancelSubscriptionResult =
  | { ok: true; cancelAtPeriodEnd: true }
  | { ok: false; error: string };

export type OpenPortalResult =
  | { ok: true; portalUrl: string }
  | { ok: false; error: string };

function getAppBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
    "http://localhost:3000"
  );
}

export async function startCheckoutAction(): Promise<StartCheckoutResult> {
  try {
    const productId = process.env.DODO_PAYMENTS_PRODUCT_ID?.trim();
    if (!productId) {
      return {
        ok: false,
        error: "DODO_PAYMENTS_PRODUCT_ID is not configured yet.",
      };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
    const user = await currentUser();
    const customerEmail =
      user?.primaryEmailAddress?.emailAddress ??
      user?.emailAddresses[0]?.emailAddress;

    const returnUrl = `${getAppBaseUrl()}/settings/billing?checkout=success`;
    const { checkoutUrl } = await createSubscriptionCheckout({
      productId,
      workspaceId: workspace.id,
      clerkOrgId: orgId,
      returnUrl,
      customerEmail,
    });

    return { ok: true, checkoutUrl };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not start checkout session.",
    };
  }
}

export async function cancelSubscriptionAction(): Promise<CancelSubscriptionResult> {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
    const snapshot = await getWorkspaceQuotaSnapshot(workspace.id);

    if (!snapshot.dodoSubscriptionId) {
      return { ok: false, error: "No active Dodo subscription found." };
    }

    // Schedules cancellation at period end so the customer keeps paid days.
    // The Dodo webhook (`subscription.cancelled` / `subscription.expired`) flips planStatus.
    await cancelDodoSubscription(snapshot.dodoSubscriptionId);

    revalidatePath("/settings/billing");
    revalidatePath("/dashboard");

    return { ok: true, cancelAtPeriodEnd: true };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not cancel subscription. Please try again.",
    };
  }
}

export async function openBillingPortalAction(): Promise<OpenPortalResult> {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
    const snapshot = await getWorkspaceQuotaSnapshot(workspace.id);

    if (!snapshot.dodoCustomerId) {
      return {
        ok: false,
        error: "No billing portal customer record exists for this workspace yet.",
      };
    }

    const returnUrl = `${getAppBaseUrl()}/settings/billing`;
    const { portalUrl } = await createCustomerPortalSession(
      snapshot.dodoCustomerId,
      returnUrl
    );

    return { ok: true, portalUrl };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not open Dodo billing portal.",
    };
  }
}
