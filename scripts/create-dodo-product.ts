import DodoPayments from "dodopayments";

const PLAN_NAME = "Unscrib Team Monthly";
const PLAN_DESCRIPTION =
  "$149/month flat · up to 1,000 approved leads/month · 3 team seats";
const PLAN_PRICE_CENTS = 14900;

async function main() {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey) {
    console.error("Missing DODO_PAYMENTS_API_KEY in environment.");
    process.exit(1);
  }

  const environment =
    process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
      ? "live_mode"
      : "test_mode";

  const confirmLive = process.argv.includes("--confirm-live");
  if (environment === "live_mode" && !confirmLive) {
    console.error(
      "Refusing to create a product in live_mode without --confirm-live."
    );
    process.exit(1);
  }

  const client = new DodoPayments({
    bearerToken: apiKey,
    environment,
  });

  const product = await client.products.create({
    name: PLAN_NAME,
    description: PLAN_DESCRIPTION,
    tax_category: "saas",
    price: {
      type: "recurring_price",
      currency: "USD",
      price: PLAN_PRICE_CENTS,
      discount: 0,
      payment_frequency_count: 1,
      payment_frequency_interval: "Month",
      // Dodo recommends 20 years for ongoing monthly subscriptions so renewals continue.
      subscription_period_count: 20,
      subscription_period_interval: "Year",
      purchasing_power_parity: false,
    },
  });

  console.log(
    JSON.stringify(
      {
        environment,
        product_id: product.product_id,
        name: product.name,
        price_cents: PLAN_PRICE_CENTS,
        currency: "USD",
        interval: "Month",
      },
      null,
      2
    )
  );
  console.log(`\nAdd to .env.local:\nDODO_PAYMENTS_PRODUCT_ID=${product.product_id}`);
}

main().catch((err) => {
  console.error("Failed to create Dodo Payments product:", err);
  process.exit(1);
});
