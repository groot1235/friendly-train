import { useState } from "react";
import Link from "next/link";
import type { DashboardOverview } from "@/db/queries/workspaces";
import { CampaignMark } from "./campaign-mark";

type Props = { overview: DashboardOverview; today: string };
const dateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const number = new Intl.NumberFormat("en-US");
const panel =
  "min-w-0 overflow-hidden rounded-xl border border-neutral-200 bg-background text-xs tabular-nums";
const header =
  "flex h-11 items-center justify-between gap-2 border-b border-neutral-200 px-3.5";
const toggle =
  "rounded px-2 py-1 text-[11px] text-neutral-600 hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-border aria-pressed:shadow-sm";

function Imports({ overview, today }: Props) {
  const [days, setDays] = useState(7);
  const [hover, setHover] = useState<number | null>(null);
  const totals = new Map<string, number>();
  for (const campaign of overview.campaigns) {
    const day = campaign.createdAt.slice(0, 10);
    totals.set(day, (totals.get(day) ?? 0) + campaign.totalRows);
  }
  const points = Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.parse(today) - (days - 1 - i) * 86400000);
    return {
      date: dateLabel.format(date),
      count: totals.get(date.toISOString().slice(0, 10)) ?? 0,
    };
  });
  const total = points.reduce((sum, p) => sum + p.count, 0);
  const step = Math.max(
    1,
    Math.ceil(Math.max(...points.map((p) => p.count)) / 4),
  );
  const x = (i: number) => (i * 100) / (days - 1);
  const y = (i: number) => 100 - (points[i].count * 25) / step;
  const path = points.reduce((d, _, i) => {
    if (!i) return "M0 " + y(0);
    const mid = (x(i - 1) + x(i)) / 2;
    return d + ` C${mid} ${y(i - 1)} ${mid} ${y(i)} ${x(i)} ${y(i)}`;
  }, "");
  return (
    <section className={panel} aria-label="Daily imports in UTC">
      <div className={header}>
        <h2 className="font-medium">
          Leads imported{" "}
          <strong className="ml-1 font-semibold">{number.format(total)}</strong>
        </h2>
        <div className="flex rounded-md bg-neutral-100 p-0.5">
          {[7, 14, 30].map((n) => (
            <button
              key={n}
              className={toggle}
              aria-pressed={days === n}
              onClick={() => {
                setDays(n);
                setHover(null);
              }}
            >
              {n}d
            </button>
          ))}
        </div>
      </div>
      <div
        className="relative mt-5 mr-6 mb-9 ml-14 h-24 text-[10px] text-neutral-500"
        onPointerLeave={() => setHover(null)}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="absolute w-full border-t border-neutral-100"
            style={{ bottom: i * 25 + "%" }}
          >
            <span className="absolute right-full mr-2 -translate-y-1/2">
              {number.format(i * step)}
            </span>
          </div>
        ))}
        {[0, 1, 2, 3].map((i) => {
          const index = Math.round((i * (days - 1)) / 3);
          return (
            <div
              key={i}
              className="absolute h-full border-l border-neutral-100"
              style={{ left: x(index) + "%" }}
            >
              <span className="absolute top-full mt-2 -translate-x-1/2 whitespace-nowrap">
                {points[index].date}
              </span>
            </div>
          );
        })}
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute size-full overflow-visible"
        >
          <defs>
            <linearGradient id="imports" x2="0" y2="1">
              <stop stopColor="var(--workspace-chart)" stopOpacity=".25" />
              <stop offset="1" stopColor="var(--workspace-chart)" stopOpacity=".015" />
            </linearGradient>
          </defs>
          <path d={path + " L100 100 H0 Z"} fill="url(#imports)" />
          <path
            d={path}
            fill="none"
            stroke="var(--workspace-chart)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {points.map((p, i) => (
          <button
            key={p.date}
            aria-label={p.date + ", " + p.count + " imported"}
            className="absolute h-full -translate-x-1/2 first-of-type:translate-x-0 last-of-type:-translate-x-full"
            style={{
              left: x(i) + "%",
              width: (i === 0 || i === days - 1 ? 50 : 100) / (days - 1) + "%",
            }}
            onPointerEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          >
            {hover === i && (
              <span
                className="absolute size-2 -translate-1/2 rounded-full bg-[var(--workspace-chart)] ring-2 ring-background"
                style={{
                  left: i === 0 ? "0%" : i === days - 1 ? "100%" : "50%",
                  top: y(i) + "%",
                }}
              />
            )}
          </button>
        ))}
        {hover !== null && (
          <span
            className="pointer-events-none absolute -top-4 rounded bg-primary px-2 py-1 text-primary-foreground"
            style={{
              left: `clamp(0px, calc(${x(hover)}% - 45px), 100% - 90px)`,
            }}
          >
            {points[hover].date} · {number.format(points[hover].count)}
          </span>
        )}
      </div>
    </section>
  );
}

const metrics = {
  needsReviewCount: "Needs review",
  approvedCount: "Approved",
  rejectedCount: "Rejected",
} as const;
type Metric = keyof typeof metrics;

function Ranking({ overview }: Pick<Props, "overview">) {
  const [key, setKey] = useState<Metric>("needsReviewCount");
  const ranked = overview.campaigns
    .filter((c) => c[key] > 0)
    .sort((a, b) => b[key] - a[key])
    .slice(0, 5);
  return (
    <section className={panel} aria-label="Top campaigns by review status">
      <div className={header}>
        <div className="flex rounded-md bg-neutral-100 p-0.5">
          {(Object.keys(metrics) as Metric[]).map((k) => (
            <button
              key={k}
              className={toggle}
              aria-pressed={key === k}
              onClick={() => setKey(k)}
            >
              {metrics[k]}
            </button>
          ))}
        </div>
        <strong className="font-semibold">
          {number.format(overview[key])}
        </strong>
      </div>
      <ul className="space-y-1.5 p-3.5">
        {ranked.map((c, i) => (
          <li key={c.id}>
            <Link
              href={`/campaigns/${c.id}${key === "needsReviewCount" ? "/review" : ""}`}
              className="group grid grid-cols-[20px_1fr_42px] items-center gap-2"
            >
              <CampaignMark name={c.name} small />
              <span className="relative truncate rounded bg-neutral-50 px-2 py-1 text-[11.5px] font-medium group-hover:underline">
                <span
                  className="absolute inset-y-0 left-0 rounded border-r-2 border-[var(--workspace-chart)] bg-[var(--workspace-chart)]"
                  style={{
                    width: (c[key] / ranked[0][key]) * 100 + "%",
                    opacity: 0.34 - i * 0.04,
                  }}
                />
                <span className="relative">{c.name}</span>
              </span>
              <span className="text-right font-medium">
                {number.format(c[key])}
              </span>
            </Link>
          </li>
        ))}
        {!ranked.length && (
          <li className="grid h-32 place-items-center text-neutral-500">
            {key === "needsReviewCount"
              ? "No drafts waiting for review"
              : "No " + metrics[key].toLowerCase() + " drafts yet"}
          </li>
        )}
      </ul>
    </section>
  );
}

export function DashboardCharts(props: Props) {
  const { overview } = props;
  return (
    <div className="space-y-3">
      <div className="grid gap-4 md:grid-cols-2">
        <Imports {...props} />
        <Ranking overview={overview} />
      </div>
      <p className="text-xs text-neutral-500">
        All campaigns · {number.format(overview.reviewedCount)} reviewed
        {overview.approvalRate !== null &&
          ` · ${overview.approvalRate}% approval rate`}
      </p>
    </div>
  );
}
