"use client";

import { OrganizationProfile, useOrganization } from "@clerk/nextjs";

export function TeamProfile({ admin }: { admin: boolean }) {
  const { organization } = useOrganization();
  const used = organization?.membersCount;
  return (
    <>
      <p className="text-sm text-muted-foreground" role="status">
        {used == null ? "Up to 3 seats" : used + " of 3 seats used"} ·{" "}
        {used != null && used >= 3
          ? "All seats are occupied."
          : "The workspace owner counts as a member."}
      </p>
      {admin && organization && organization.maxAllowedMemberships !== 3 && (
        <p className="text-sm text-destructive" role="alert">
          The membership limit does not match your plan. Contact support before
          inviting teammates.
        </p>
      )}
      <OrganizationProfile
        routing="hash"
        appearance={{
          elements: {
            rootBox: "w-full! min-w-0!",
            cardBox:
              "w-full! max-w-none! shadow-none! rounded-xl! border! border-neutral-200!",
          },
        }}
      >
        <OrganizationProfile.Page label="members" />
        <OrganizationProfile.Page label="general" />
      </OrganizationProfile>
      {admin && (
        <details className="rounded-lg border p-4 text-sm">
          <summary className="cursor-pointer font-medium">
            Before deleting an organization
          </summary>
          <p className="mt-2 text-muted-foreground">
            Deletion in General can permanently remove access to workspace data.
            To stop renewal, use Billing instead. Pausing or canceling retains
            your records and CSV access.
          </p>
        </details>
      )}
    </>
  );
}
