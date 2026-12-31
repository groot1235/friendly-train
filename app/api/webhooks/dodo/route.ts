import { NextResponse } from "next/server";
import DodoPayments from "dodopayments";
import { z } from "zod";
import {
  PLAN_MONTHLY_QUOTA,
  getDodoEnvironment,
  getDodoWebhookKey,
  retrieveDodoSubscription,
} from "@/lib/dodo";
import {
  getWorkspaceByDodoSubscriptionId,
  updateWorkspaceBilling,
} from "@/db/queries/workspaces";
import { logEvent } from "@/lib/logger";

const workspaceIdSchema = z.string().uuid();

function getWebhookVerifierClient(webhookKey: string): DodoPayments {
  return new DodoPayments({
    bearerToken: process.env.DODO_PAYMENTS_API_KEY?.trim() || "webhook-only",
    webhookKey,
    environment: getDodoEnvironment(),
  });
}

async function resolveWorkspaceId(data: {
  subscription_id?: string | null;
  metadata?: Record<string, string | number | boolean> | null;
}): Promise<string | null> {
  const metadataWorkspaceId = data.metadata?.workspaceId;
  if (typeof metadataWorkspaceId === "string") {
    const parsed = workspaceIdSchema.safeParse(metadataWorkspaceId);
    if (parsed.success) {
      return parsed.data;
    }
  }

  if (data.subscription_id) {
    const existing = await getWorkspaceByDodoSubscriptionId(
      data.subscription_id
    );
    if (existing) {
      return existing.id;
    }
  }

  return null;
}

export async function POST(req: Request) {
  const webhookSecret = getDodoWebhookKey();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Webhook secret is not configured." },
      { status: 500 }
    );
  }

  const webhookId = req.headers.get("webhook-id");
  const webhookSignature = req.headers.get("webhook-signature");
  const webhookTimestamp = req.headers.get("webhook-timestamp");

  if (!webhookId || !webhookSignature || !webhookTimestamp) {
    logEvent("warn", "dodo.webhook.signature_failed", {
      reason: "missing_headers",
    });
    return NextResponse.json(
      { error: "Missing webhook signature headers." },
      { status: 401 }
    );
  }

  const rawBody = await req.text();
  const client = getWebhookVerifierClient(webhookSecret);

  let event: DodoPayments.UnwrapWebhookEvent;
  try {
    event = client.webhooks.unwrap(rawBody, {
      headers: {
        "webhook-id": webhookId,
        "webhook-signature": webhookSignature,
        "webhook-timestamp": webhookTimestamp,
      },
      key: webhookSecret,
    });
  } catch {
    logEvent("warn", "dodo.webhook.signature_failed", {
      reason: "invalid_signature",
    });
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  // Handle subscription lifecycle events idempotently.
  // Data ownership invariant: never delete workspace, campaigns, leads, drafts, or source URLs.
  let matchedWorkspaceId: string | null = null;

  switch (event.type) {
    case "subscription.active":
    case "subscription.renewed": {
      const workspaceId = await resolveWorkspaceId(event.data);
      matchedWorkspaceId = workspaceId;
      if (workspaceId) {
        await updateWorkspaceBilling(workspaceId, {
          planStatus: "active",
          monthlyQuota: PLAN_MONTHLY_QUOTA,
          dodoCustomerId: event.data.customer?.customer_id ?? null,
          dodoSubscriptionId: event.data.subscription_id ?? null,
        });
      }
      break;
    }

    case "subscription.past_due": {
      // Grace period remains open; keep access active while syncing IDs.
      const workspaceId = await resolveWorkspaceId(event.data);
      matchedWorkspaceId = workspaceId;
      if (workspaceId) {
        await updateWorkspaceBilling(workspaceId, {
          planStatus: "active",
          dodoCustomerId: event.data.customer?.customer_id ?? undefined,
          dodoSubscriptionId: event.data.subscription_id ?? undefined,
        });
      }
      break;
    }

    case "subscription.on_hold": {
      const workspaceId = await resolveWorkspaceId(event.data);
      matchedWorkspaceId = workspaceId;
      if (workspaceId) {
        await updateWorkspaceBilling(workspaceId, {
          planStatus: "paused",
          dodoCustomerId: event.data.customer?.customer_id ?? undefined,
          dodoSubscriptionId: event.data.subscription_id ?? undefined,
        });
      }
      break;
    }

    case "subscription.paused":
    case "subscription.unpaused": {
      const workspaceId = await resolveWorkspaceId(event.data);
      matchedWorkspaceId = workspaceId;
      if (workspaceId) {
        // Re-read current subscription state when API key is configured so out-of-order
        // pause/unpause deliveries always apply the true status.
        let nextStatus: "active" | "paused" | "canceled" =
          event.type === "subscription.paused" ? "paused" : "active";

        if (
          event.data.subscription_id &&
          process.env.DODO_PAYMENTS_API_KEY?.trim()
        ) {
          const current = await retrieveDodoSubscription(
            event.data.subscription_id
          );
          if (current.status === "paused" || current.status === "on_hold") {
            nextStatus = "paused";
          } else if (
            current.status === "active" ||
            current.status === "past_due"
          ) {
            nextStatus = "active";
          } else if (
            current.status === "cancelled" ||
            current.status === "expired"
          ) {
            nextStatus = "canceled";
          }
        }

        await updateWorkspaceBilling(workspaceId, {
          planStatus: nextStatus,
          ...(nextStatus === "active"
            ? { monthlyQuota: PLAN_MONTHLY_QUOTA }
            : {}),
          dodoCustomerId: event.data.customer?.customer_id ?? undefined,
          dodoSubscriptionId: event.data.subscription_id ?? undefined,
        });
      }
      break;
    }

    case "subscription.cancelled": {
      const workspaceId = await resolveWorkspaceId(event.data);
      matchedWorkspaceId = workspaceId;
      if (workspaceId) {
        // If cancellation is scheduled for period end, keep paid access until `subscription.expired`.
        const isScheduledPeriodEnd =
          Boolean(event.data.cancel_at_next_billing_date) &&
          Boolean(event.data.next_billing_date) &&
          new Date(event.data.next_billing_date).getTime() > Date.now();

        await updateWorkspaceBilling(workspaceId, {
          planStatus: isScheduledPeriodEnd ? "active" : "canceled",
          dodoCustomerId: event.data.customer?.customer_id ?? undefined,
          dodoSubscriptionId: event.data.subscription_id ?? undefined,
        });
      }
      break;
    }

    case "subscription.expired": {
      const workspaceId = await resolveWorkspaceId(event.data);
      matchedWorkspaceId = workspaceId;
      if (workspaceId) {
        await updateWorkspaceBilling(workspaceId, {
          planStatus: "canceled",
          dodoCustomerId: event.data.customer?.customer_id ?? undefined,
          dodoSubscriptionId: event.data.subscription_id ?? undefined,
        });
      }
      break;
    }

    default:
      break;
  }

  logEvent("info", "dodo.webhook.processed", {
    webhookId,
    eventType: event.type,
    workspaceId: matchedWorkspaceId,
  });

  return NextResponse.json({ received: true }, { status: 200 });
}
