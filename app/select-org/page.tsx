import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { OrganizationList, UserButton } from "@clerk/nextjs";
import { LogoMark } from "@/components/brand/logo";

export default function SelectOrgPage() {
  return (
    <Suspense fallback={<div className="shell-fallback min-h-screen bg-background" />}>
      <Selector />
    </Suspense>
  );
}
async function Selector() {
  const dark = (await cookies()).get("unscrib-theme")?.value !== "light";
  return (
    <div
      className={
        (dark ? "dark " : "") +
        "flex min-h-screen flex-col bg-muted text-foreground [font-family:var(--font-geist-sans)]"
      }
    >
      <header className="flex h-[50px] items-center justify-between border-b border-border bg-background px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground"
        >
          <LogoMark className="size-6" />
          <span>Unscrib</span>
        </Link>
        <Suspense>
          <UserButton />
        </Suspense>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <div className="mb-6 max-w-md text-center">
          <h1 className="text-base font-semibold tracking-tight text-foreground">
            Choose your workspace
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Seat limits include the workspace owner.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="h-[340px] w-full max-w-md animate-pulse rounded-xl border border-border bg-card" />
          }
        >
          <OrganizationList
            hidePersonal={true}
            afterCreateOrganizationUrl="/dashboard"
            afterSelectOrganizationUrl="/dashboard"
          />
        </Suspense>
      </main>
    </div>
  );
}
