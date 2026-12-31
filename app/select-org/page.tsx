import Link from "next/link";
import { Suspense } from "react";
import { OrganizationList, UserButton } from "@clerk/nextjs";
import { LogoMark } from "@/components/brand/logo";

export default function SelectOrgPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FA]">
      <header className="flex h-16 items-center justify-between border-b border-border bg-background px-4 sm:px-6 lg:px-8">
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Choose your workspace
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Each Unscrib workspace includes up to 3 team seats.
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
