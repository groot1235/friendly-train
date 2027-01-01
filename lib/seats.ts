import { clerkClient } from "@clerk/nextjs/server";
import { seatsFit, type Tier } from "./plans";
export async function enforceSeats(
  organizationId: string,
  tier: Tier,
  apply = false,
) {
  const { organizations } = await clerkClient();
  const check = async () => {
    const members = await organizations.getOrganizationMembershipList({
      organizationId,
      limit: 1,
    });
    const pending = await organizations.getOrganizationInvitationList({
      organizationId,
      status: ["pending"],
      limit: 1,
    });
    if (!seatsFit(tier, members.totalCount, pending.totalCount))
      throw Error("Resolve outstanding invitations and seat usage first");
  };
  await check();
  if (apply) {
    const maxAllowedMemberships = tier === "starter" ? 1 : 3;
    const org = await organizations.updateOrganization(organizationId, {
      maxAllowedMemberships,
    });
    if (org.maxAllowedMemberships !== maxAllowedMemberships)
      throw Error("Seat limit unavailable");
    await check();
  }
}
