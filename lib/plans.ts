export type Tier = "starter" | "pro";
export function tiersEnabled() {
  return process.env.PRICING_TIERS === "true";
}
export const planSummary = () =>
  tiersEnabled()
    ? "Starter $49/month for one seat and 250 approvals per cycle. Pro $149/month for three seats and 1,000 approvals per cycle."
    : "$149/month per workspace includes up to 3 team seats and 1,000 approved leads per billing cycle.";
export function productTier(id: string): Tier | null {
  if (id && id === process.env.DODO_PAYMENTS_PRODUCT_ID) return "pro";
  if (id && id === process.env.DODO_STARTER_PRODUCT_ID) return "starter";
  return null;
}
export function checkoutProduct(tier: Tier) {
  const id =
    tier === "starter"
      ? tiersEnabled()
        ? process.env.DODO_STARTER_PRODUCT_ID
        : undefined
      : process.env.DODO_PAYMENTS_PRODUCT_ID;
  if (id && productTier(id) === tier) return id;
}
export function seatsFit(tier: Tier, members: number, pending: number) {
  return (
    members >= 1 &&
    pending >= 0 &&
    members + pending <= (tier === "starter" ? 1 : 3)
  );
}
