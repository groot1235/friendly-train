import { NextResponse } from "next/server";
import DodoPayments from "dodopayments";
import {
  getDodoClient,
  getDodoEnvironment,
  getDodoWebhookKey,
} from "@/lib/dodo";
import { synchronizeBilling } from "@/lib/billing-sync";
import { logEvent } from "@/lib/logger";

function getWebhookVerifierClient(webhookKey: string): DodoPayments {
  return new DodoPayments({
    bearerToken: process.env.DODO_PAYMENTS_API_KEY?.trim() || "webhook-only",
    webhookKey,
    environment: getDodoEnvironment(),
  });
}

export async function POST(req: Request) {
  const webhookSecret = getDodoWebhookKey();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Webhook secret is not configured." },
      { status: 500 },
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
      { status: 401 },
    );
  }

  const rawBody = await req.text();

  let event: DodoPayments.UnwrapWebhookEvent;
  try {
    const client = getWebhookVerifierClient(webhookSecret);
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
      { status: 401 },
    );
  }

  try {
    const data = event.data;
    if (
      event.type.startsWith("subscription.") &&
      "subscription_id" in data &&
      typeof data.subscription_id === "string"
    ) {
      await synchronizeBilling(data.subscription_id, webhookId);
    } else if (
      /^(payment|refund|dispute)\./.test(event.type) &&
      "payment_id" in data &&
      typeof data.payment_id === "string"
    ) {
      const payment = await getDodoClient().payments.retrieve(data.payment_id);
      for (const id of new Set(
        payment.subscription_ids ??
          (payment.subscription_id ? [payment.subscription_id] : []),
      )) {
        await synchronizeBilling(id, webhookId + "-" + id);
      }
    }
    return NextResponse.json({ received: true });
  } catch {
    logEvent("error", "billing.sync_failed", { eventType: event.type });
    return NextResponse.json(
      { error: "Billing sync unavailable" },
      { status: 503 },
    );
  }
}
