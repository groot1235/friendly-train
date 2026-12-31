import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { LogoMark } from "@/components/brand/logo";

async function SignUpContent() {
  const { userId, orgId } = await auth();

  if (userId) {
    redirect(orgId?"/dashboard":"/select-org");
  }

  return (
    <SignUp
      forceRedirectUrl="/select-org"
      fallbackRedirectUrl="/select-org"
    />
  );
}

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8FA] px-4 py-12">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground"
      >
        <LogoMark className="size-7" />
        <span>Unscrib</span>
      </Link>

      <Suspense
        fallback={
          <div className="h-[460px] w-full max-w-sm animate-pulse rounded-xl border border-border bg-card" />
        }
      >
        <SignUpContent />
      </Suspense>
    </div>
  );
}
