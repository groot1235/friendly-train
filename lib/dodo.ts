import DodoPayments from "dodopayments";

export const PLAN_MONTHLY_PRICE_CENTS = 14900; // $149.00 USD / month
export const PLAN_MONTHLY_QUOTA = 1000;
export const PLAN_CURRENCY = "USD" as const;

export function getDodoEnvironment(): "test_mode" | "live_mode" {
  const mode = process.env.DODO_PAYMENTS_ENVIRONMENT;
  if (mode !== "live_mode" && mode !== "test_mode")
    throw new Error("Invalid billing environment");
  return mode;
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
    timeout: 10000,
    maxRetries: 0,
    webhookKey: getDodoWebhookKey(),
    environment: getDodoEnvironment(),
  });
}

export async function validateProduct(
  id: string,
  tier: "starter" | "pro" = "pro",
) {
  const { price } = await getDodoClient().products.retrieve(id);
  if (
    price.type !== "recurring_price" ||
    price.price !== (tier === "starter" ? 4900 : PLAN_MONTHLY_PRICE_CENTS) ||
    price.currency !== "USD" ||
    price.payment_frequency_interval !== "Month" ||
    price.payment_frequency_count !== 1 ||
    price.subscription_period_interval !== "Year" ||
    price.subscription_period_count !== 20 ||
    price.trial_period_days ||
    price.discount_bps
  )
    throw new Error("Incorrect billing product");
}
export async function createSubscriptionCheckout(input: {
  productId: string;
  workspaceId: string;
  clerkOrgId: string;
  returnUrl: string;
  checkoutToken: string;
  customerId: string | null;
  customerEmail?: string;
}): Promise<{ checkoutUrl: string; sessionId: string }> {
  const client = getDodoClient();

  const session = await client.checkoutSessions.create({
    billing_currency: "USD",
    feature_flags: {
      allow_currency_selection: false,
      allow_discount_code: false,
    },
    product_cart: [{ product_id: input.productId, quantity: 1 }],
    ...(input.customerId
      ? { customer: { customer_id: input.customerId } }
      : input.customerEmail
        ? { customer: { email: input.customerEmail } }
        : {}),
    return_url: input.returnUrl,
    metadata: {
      workspaceId: input.workspaceId,
      checkoutToken: input.checkoutToken,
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
  returnUrl: string,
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
