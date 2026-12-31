import { Suspense } from "react";
import { OrganizationProfile } from "@clerk/nextjs";

export default function TeamSettingsPage() {
  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <h1 className="text-base font-semibold tracking-tight text-neutral-900">
          Team
        </h1>
      </header>
      <div className="mx-auto space-y-4 max-w-5xl pt-2 sm:pt-5">
        <p className="text-[13px] text-neutral-600">
          Invite teammates and manage roles. Each workspace includes up to three
          seats.
        </p>
        <Suspense
          fallback={
            <div className="h-[460px] w-full animate-pulse rounded-xl border border-border bg-card" />
          }
        >
          <OrganizationProfile
            routing="hash"
            appearance={{
              elements: {
                rootBox: "w-full! min-w-0!",
                cardBox:
                  "w-full! max-w-none! shadow-none! rounded-xl! border! border-neutral-200!",
              },
            }}
          />
        </Suspense>
      </div>
    </div>
  );
}
