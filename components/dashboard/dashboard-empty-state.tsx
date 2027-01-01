import Link from "next/link";
import { Mail, Plus, Check } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";

export function DashboardEmptyState({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center bg-background px-6 text-center",
        embedded
          ? "h-full py-4"
          : "min-h-[320px] rounded-xl border border-border py-10",
      )}
    >
      <div
        aria-hidden
        className={cn(
          "relative grid h-24 w-44 place-items-center",
          embedded ? "mb-2 scale-90" : "mb-4",
        )}
      >
        {[-12, 12, 0].map((angle) => (
          <div
            key={angle}
            className="absolute flex h-20 w-28 flex-col gap-2 rounded-lg border border-neutral-200 bg-background p-3 shadow-sm"
            style={{
              transform:
                "translate(" +
                angle * 2 +
                "px, " +
                (angle ? 0 : -7) +
                "px) rotate(" +
                angle +
                "deg)",
            }}
          >
            <Mail className="size-4 text-neutral-600" />
            <span className="h-1 w-2/3 rounded bg-neutral-200" />
            <span className="h-1 rounded bg-neutral-100" />
            <span className="h-1 w-4/5 rounded bg-neutral-100" />
          </div>
        ))}
        <span className="absolute right-6 bottom-3 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground ring-4 ring-background">
          <Check className="size-3.5" />
        </span>
      </div>

      <h2
        className={cn(
          "font-semibold tracking-tight text-foreground",
          embedded ? "mt-1 text-[17px]" : "mt-4 text-[20px]",
        )}
      >
        Create your first campaign
      </h2>
      <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-muted-foreground">
        Import leads from a CSV, check the sources behind each draft, and copy
        approved emails into your own mailbox.
      </p>

      <div
        className={cn(
          "flex flex-col items-center gap-2",
          embedded ? "mt-3.5" : "mt-5",
        )}
      >
        <Link
          href="/campaigns/new"
          className={cn(
            buttonVariants({ size: "sm" }),
            "h-8 gap-1.5 rounded-[6px] bg-primary px-3 text-[13px] font-medium text-primary-foreground shadow-none transition-colors duration-150 hover:bg-primary/90",
          )}
        >
          <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
          New campaign
        </Link>

        <a
          download
          href="/unscrib-sample.csv"
          className="text-sm underline underline-offset-4"
        >
          Download sample CSV
        </a>
        <ol className="my-3 list-decimal space-y-2 pl-5 text-left text-sm">
          <li>Describe your offer and audience.</li>
          <li>Import a CSV and check exclusions.</li>
          <li>Start research and review each draft.</li>
        </ol>
        <details className="w-full max-w-sm rounded-lg border p-3 text-left text-sm">
          <summary className="cursor-pointer font-medium">
            Preview a fictional campaign
          </summary>
          <p className="mt-3">Studio outreach · 3 rows · 2 unique leads</p>
          <p className="mt-1 text-muted-foreground">
            Mina Park · Example Studio · Duplicate removed
          </p>
          <p className="text-muted-foreground">
            Lee Chen · Example Labs · Ready for research
          </p>
          <p className="mt-2 text-xs">
            Preview only. Nothing is saved or sent.
          </p>
        </details>
        <Link
          href="/settings/exclusions"
          className="text-[12.5px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          Manage exclusions →
        </Link>
      </div>
    </div>
  );
}
