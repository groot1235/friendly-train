import { Show } from "@clerk/nextjs";
import { Suspense } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const includedFeatures = [
  "Four touches per lead",
  "Live public source URL next to every factual claim",
  "Keyboard review queue (J approve, E edit, K reject)",
  "Copy approved emails to your own mailbox",
  "Pause or schedule cancellation in Billing",
  "Rejected and skipped drafts do not consume approvals",
  "Export CSV forever (even after cancel)",
];

export function PricingCard({starter,pro}:{starter?:boolean;pro?:boolean}) {
  return (
    <Card className="mx-auto max-w-lg border border-border bg-card shadow-sm ring-0">
      <CardHeader className="gap-2 border-b border-border pb-6">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-lg font-semibold">{starter?"Starter":pro?"Pro":"Team Plan"}</CardTitle>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
            Flat rate
          </span>
        </div>
        <div className="flex items-baseline gap-1.5 pt-1">
          <span className="text-4xl font-bold tracking-tight text-foreground tabular-nums">
            {starter?"$49":"$149"}
          </span>
          <span className="text-sm text-muted-foreground">
            /month per workspace
          </span>
        </div>
        <CardDescription>
          {starter?"250 approvals per cycle · 1 seat":"1,000 approvals per cycle · 3 seats"}
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-6">
        <ul className="space-y-3">
          {includedFeatures.map((feature) => (
            <li
              key={feature}
              className="flex items-start gap-2.5 text-sm text-foreground"
            >
              <Check
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-emerald-700"
              />
              <span>
                {feature ===
                  "Rejected and skipped drafts do not consume approvals" ||
                feature === "Export CSV forever (even after cancel)" ? (
                  <strong className="font-semibold">{feature}</strong>
                ) : (
                  feature
                )}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>

      <CardFooter className="flex-col items-stretch gap-3 border-t border-border bg-muted/40 pt-5 pb-5">
        <Suspense>
          <Show when="signed-in">
            <Link
              href="/settings/billing"
              className={buttonVariants({ size: "lg" })}
            >
              Manage workspace billing
            </Link>
          </Show>
          <Show when="signed-out">
            <Link
              href="/sign-up"
              className={cn(
                buttonVariants({ size: "lg" }),
                "w-full justify-center",
              )}
            >
              Try 50 approvals free
            </Link>
            <p className="text-center text-xs text-muted-foreground">
              No credit card required for your 50 lifetime free approvals.
            </p>
          </Show>
        </Suspense>
      </CardFooter>
    </Card>
  );
}
