import DodoPayments from "dodopayments";

export const PLAN_MONTHLY_PRICE_CENTS = 14900; // $149.00 USD / month
export const PLAN_MONTHLY_QUOTA = 1000;
export const PLAN_CURRENCY = "USD" as const;

export function getDodoEnvironment(): "test_mode" | "live_mode" {
  return process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
    ? "live_mode"
    : "test_mode";
}

export function getDodoWebhookKey(): string | null {
  return (
    process.env.DODO_PAYMENTS_WEBHOOK_SECRET?.trim() ||
    process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim() ||
    null
  );
}

export function getDodoClient(): DodoPayments {
  const bearerToken = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!bearerToken) {
    throw new Error("DODO_PAYMENTS_API_KEY is not configured.");
  }

  return new DodoPayments({
    bearerToken,
    webhookKey: getDodoWebhookKey(),
    environment: getDodoEnvironment(),
  });
}

export async function createSubscriptionCheckout(input: {
  productId: string;
  workspaceId: string;
  clerkOrgId: string;
  returnUrl: string;
  customerEmail?: string;
}): Promise<{ checkoutUrl: string; sessionId: string }> {
  const client = getDodoClient();

  const session = await client.checkoutSessions.create({
    product_cart: [{ product_id: input.productId, quantity: 1 }],
    ...(input.customerEmail
      ? { customer: { email: input.customerEmail } }
      : {}),
    return_url: input.returnUrl,
    metadata: {
      workspaceId: input.workspaceId,
      clerkOrgId: input.clerkOrgId,
    },
  });

  if (!session.checkout_url) {
    throw new Error("Dodo Payments did not return a checkout URL.");
  }

  return {
    checkoutUrl: session.checkout_url,
    sessionId: session.session_id,
  };
}

export async function retrieveDodoSubscription(subscriptionId: string) {
  const client = getDodoClient();
  return client.subscriptions.retrieve(subscriptionId);
}

export async function cancelDodoSubscription(subscriptionId: string) {
  const client = getDodoClient();

  return client.subscriptions.update(subscriptionId, {
    cancel_at_next_billing_date: true,
  });
}

export async function createCustomerPortalSession(
  customerId: string,
  returnUrl: string
): Promise<{ portalUrl: string }> {
  const client = getDodoClient();

  const session = await client.customers.customerPortal.create(customerId, {
    return_url: returnUrl,
  });

  if (!session.link) {
    throw new Error("Dodo Payments did not return a billing portal link.");
  }

  return { portalUrl: session.link };
}
