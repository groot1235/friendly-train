export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading campaigns">
      {/* Thin top header skeleton */}
      <div className="flex h-[50px] items-center justify-between border-b border-border bg-background px-6">
        <div className="h-5 w-28 animate-pulse rounded-[5px] bg-muted" />
        <div className="h-8 w-28 animate-pulse rounded-[6px] bg-accent" />
      </div>

      <div className="space-y-4 px-5 py-4">
        {/* Tabs + toolbar skeleton */}
        <div className="space-y-3">
          <div className="h-8 w-80 max-w-full xl:hidden animate-pulse rounded-[7px] bg-muted" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-18 animate-pulse rounded-[6px] bg-muted" />
              <div className="hidden h-8 w-20 animate-pulse rounded-[6px] bg-muted md:block" />
            </div>
            <div className="h-8 w-48 animate-pulse rounded-[6px] bg-muted" />
          </div>

          {/* Table skeleton */}
          <div className="overflow-hidden rounded-[8px] border border-border bg-background">
            <div className="h-[34px] border-b border-border bg-neutral-50" />
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="flex h-[50px] items-center justify-between gap-4 border-b border-border px-3.5 last:border-b-0"
              >
                <div className="flex items-center gap-2.5">
                  <div className="size-7 animate-pulse rounded-[6px] bg-muted" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-44 animate-pulse rounded bg-accent" />
                    <div className="h-2.5 w-24 animate-pulse rounded bg-muted" />
                  </div>
                </div>
                <div className="hidden h-3.5 w-20 animate-pulse rounded bg-muted sm:block" />
                <div className="hidden h-3.5 w-10 animate-pulse rounded bg-muted md:block" />
                <div className="hidden h-1.5 w-20 animate-pulse rounded-full bg-muted lg:block" />
                <div className="h-3.5 w-16 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        </div>

        {/* Lower 2-column panel skeleton */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-[206px] animate-pulse rounded-[8px] border border-border bg-neutral-50" />
          <div className="h-[206px] animate-pulse rounded-[8px] border border-border bg-neutral-50" />
        </div>
      </div>

      <span className="sr-only">Loading workspace campaigns.</span>
    </div>
  );
}
