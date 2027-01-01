"use client";

import { Toaster } from "@/components/ui/toast";
import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, OrganizationSwitcher, UserButton } from "@clerk/nextjs";
import {
  Menu,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Users,
} from "lucide-react";
import { cn } from "cn";
import { LogoMark } from "@/components/brand/logo";
import { formatPlanLabel } from "@/lib/dashboard";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export interface SidebarQuota {
  label: string;
  planStatus: "trial" | "active" | "paused" | "canceled";
  approvedCount: number;
  approvalLimit: number;
  needsReviewCount?: number;
}

const SIDEBAR_STORAGE_KEY = "unscrib:sidebar-collapsed";
const SIDEBAR_EVENT = "unscrib:sidebar-collapse-change";

function subscribeCollapsed(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getCollapsedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerCollapsedSnapshot(): boolean {
  return false;
}

function setCollapsedPref(next: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions).
  }
}

const subscribeNoop = () => () => {};
function useIsClient(): boolean {
  return React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
}

type IconProps = { className?: string; strokeWidth?: number };

function DashboardIcon({ className, strokeWidth = 2 }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      fill="none"
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        d="M3 6.5c0-1.933 1.567-3.5 3.5-3.5 1.933 0 3.5 1.567 3.5 3.5c0 1.933-1.567 3.5-3.5 3.5-1.933 0-3.5-1.567-3.5-3.5Z"
        fill="none"
      />
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        d="M3 17.5c0-1.933 1.567-3.5 3.5-3.5 1.933 0 3.5 1.567 3.5 3.5c0 1.933-1.567 3.5-3.5 3.5-1.933 0-3.5-1.567-3.5-3.5Z"
        fill="none"
      />
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        d="M14 6.5c0-1.933 1.567-3.5 3.5-3.5 1.933 0 3.5 1.567 3.5 3.5c0 1.933-1.567 3.5-3.5 3.5-1.933 0-3.5-1.567-3.5-3.5Z"
        fill="none"
      />
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        d="M14 17.5c0-1.933 1.567-3.5 3.5-3.5 1.933 0 3.5 1.567 3.5 3.5c0 1.933-1.567 3.5-3.5 3.5-1.933 0-3.5-1.567-3.5-3.5Z"
        fill="none"
      />
    </svg>
  );
}

function ExclusionsIcon({ className, strokeWidth = 2 }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      fill="none"
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        d="m9 15 3-3m0 0 3-3m-3 3L9 9m3 3 3 3m-3 6.15c-5.053 0-9.15-4.097-9.15-9.15 0-5.053 4.097-9.15 9.15-9.15c5.053 0 9.15 4.097 9.15 9.15 0 5.053-4.097 9.15-9.15 9.15Z"
        fill="none"
      />
    </svg>
  );
}

function IntegrationsIcon({ className, strokeWidth = 2 }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      fill="none"
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        d="m6.054 8.38 5.756-4.513c1.638-1.284 2.457-1.926 3.018-1.863.485.055.912.366 1.136.828.26.533-.003 1.58-.53 3.673l-.44 1.753c-.211.838-.316 1.257-.244 1.62.064.32.221.611.45.83.259.249.652.361 1.438.585l.51.146c1.512.432 2.268.648 2.57 1.087.264.382.348.872.23 1.328-.137.526-.772 1.014-2.041 1.99l-5.652 4.342c-1.628 1.25-2.442 1.876-3 1.81c-.493-.066-.919-.38-1.129-.831c-.257-.532.003-1.565.522-3.63l.394-1.568c.211-.838.316-1.257.244-1.621c-.063-.316-.22-.605-.45-.83c-.259-.248-.652-.36-1.438-.585l-.568-.162c-1.496-.427-2.244-.64-2.546-1.077c-.264-.387-.35-.868-.234-1.322c.132-.524.756-1.013 2.004-1.99Z"
        fill="none"
      />
    </svg>
  );
}

function BillingIcon({ className, strokeWidth = 2 }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      fill="none"
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        d="M2 14.5V11c0-2.8 0-4.2.545-5.27c.479-.941 1.244-1.706 2.185-2.185C5.8 3 7.2 3 10 3h3.5c1.398 0 2.097 0 2.648.228c.735.304 1.32.889 1.624 1.624c.207.5.226 1.123.228 2.28M2 14.5c0 1.33 0 2.495.38 3.413c.508 1.225 1.481 2.199 2.707 2.706C6.005 21 7.17 21 9.5 21h5c2.33 0 3.495 0 4.413-.38c1.225-.508 2.199-1.481 2.706-2.707C22 16.995 22 15.83 22 14.5c0-2.33 0-3.495-.38-4.413c-.508-1.225-1.481-2.199-2.707-2.706c-.293-.12-.6-.204-.913-.251M2 14.5c0-2.33 0-3.495.38-4.413c.508-1.226 1.482-2.2 2.708-2.707C6.005 7 7.17 7 9.5 7h5c1.634 0 2.695 0 3.5.131M14 12h3"
        fill="none"
      />
    </svg>
  );
}

function MoonIcon({ className, strokeWidth = 2 }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      fill="none"
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        d="M21 11.966c-1.425 2.259-4.086 3.416-6.71 2.918-2.624-.498-4.676-2.551-5.173-5.174-.498-2.624.659-5.285 2.918-6.71H12c-4.971 0-9 4.029-9 9 0 4.971 4.029 9 9 9 4.971 0 9-4.029 9-9z"
        fill="none"
      />
    </svg>
  );
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<IconProps>;
  matchNestedCampaigns?: boolean;
  showPendingCount?: boolean;
}

const primaryItems: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: DashboardIcon,
    matchNestedCampaigns: true,
    showPendingCount: true,
  },
  { label: "New campaign", href: "/campaigns/new", icon: Plus },
];

const managementItems: NavItem[] = [
  { label: "Exclusions", href: "/settings/exclusions", icon: ExclusionsIcon },
  {
    label: "Integrations",
    href: "/settings/integrations",
    icon: IntegrationsIcon,
  },
];

const settingsItems: NavItem[] = [
  { label: "Team", href: "/settings/team", icon: Users },
  { label: "Billing", href: "/settings/billing", icon: BillingIcon },
];

function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (pathname === item.href) return true;
  if (item.matchNestedCampaigns) {
    return (
      pathname.startsWith("/campaigns/") &&
      !pathname.startsWith("/campaigns/new")
    );
  }
  return item.href !== "/dashboard" && pathname.startsWith(item.href);
}

function NavGroup({
  items,
  collapsed,
  pendingCount,
  onNavigate,
}: {
  items: NavItem[];
  collapsed: boolean;
  pendingCount?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <div className="space-y-0.5">
      {items.map((item) => {
        const Icon = item.icon;
        const active = isNavItemActive(pathname, item);
        const count =
          item.showPendingCount && pendingCount && pendingCount > 0
            ? pendingCount
            : null;

        const linkEl = (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={cn(
              "flex h-8 items-center rounded-lg text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D52E6]/35",
              collapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
              active
                ? "bg-sidebar-accent font-medium text-foreground"
                : "font-normal text-neutral-600 hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon
              strokeWidth={1.7}
              className={cn(
                "size-[15px] shrink-0",
                active ? "text-foreground" : "text-muted-foreground",
              )}
              aria-hidden="true"
            />
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {count !== null && (
                  <span
                    className={cn(
                      "rounded-[4px] px-1.5 py-0.5 text-[11px] leading-none font-medium tabular-nums",
                      active
                        ? "bg-background text-neutral-600 ring-1 ring-border"
                        : "bg-accent text-neutral-600",
                    )}
                    aria-label={`${count} drafts waiting for review`}
                  >
                    {count.toLocaleString()}
                  </span>
                )}
              </>
            )}
          </Link>
        );

        if (!collapsed) return linkEl;

        return (
          <Tooltip key={item.href}>
            <TooltipTrigger render={linkEl} />
            <TooltipContent
              side="right"
              sideOffset={8}
              className="bg-primary text-xs text-primary-foreground"
            >
              <span>{item.label}</span>
              {count !== null && (
                <span className="ml-1.5 text-neutral-300 tabular-nums">
                  {count}
                </span>
              )}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

function NavSkeleton({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="space-y-1">
      {[0, 1].map((i) => (
        <div
          key={i}
          className={cn(
            "h-8 rounded-[6px] bg-accent",
            collapsed ? "mx-auto w-8" : "w-full",
          )}
        />
      ))}
    </div>
  );
}

function PlanUsage({
  quota,
  collapsed,
  onNavigate,
}: {
  quota: SidebarQuota;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pct =
    quota.approvalLimit > 0
      ? Math.min(
          100,
          Math.round((quota.approvedCount / quota.approvalLimit) * 100),
        )
      : 0;

  const planLabel = formatPlanLabel(quota.planStatus);
  const isInactive =
    quota.planStatus === "paused" || quota.planStatus === "canceled";
  const barColor = isInactive
    ? "bg-[#A3A3A3]"
    : pct >= 100
      ? "bg-red-600"
      : pct >= 80
        ? "bg-amber-500"
        : "bg-[#2D52E6]";

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <Link
              href="/settings/billing"
              onClick={onNavigate}
              aria-label={`${planLabel}: ${quota.approvedCount} of ${quota.approvalLimit} approvals used`}
              className="mx-auto flex size-8 flex-col items-center justify-center rounded-[6px] hover:bg-accent"
            />
          }
        >
          <div className="h-1 w-5 overflow-hidden rounded-full bg-neutral-200">
            <div
              className={cn("h-full rounded-full", barColor)}
              style={{ width: `${pct}%` }}
            />
          </div>
        </TooltipTrigger>
        <TooltipContent
          side="right"
          sideOffset={8}
          className="bg-primary text-xs text-primary-foreground"
        >
          <p className="font-medium">{planLabel}</p>
          <p className="text-neutral-300 tabular-nums">
            {quota.approvedCount.toLocaleString()} /{" "}
            {quota.approvalLimit.toLocaleString()} used
            <br />
            {quota.label}
          </p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div className="space-y-2 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-2 text-[12px]">
        <span className="font-medium text-foreground">{planLabel}</span>
        <span className="text-[11.5px] text-muted-foreground tabular-nums">
          {quota.approvedCount.toLocaleString()} /{" "}
          {quota.approvalLimit.toLocaleString()}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Approvals used"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1 w-full overflow-hidden rounded-full bg-neutral-200"
      >
        <div
          className={cn(
            "h-full rounded-full transition-all duration-150",
            barColor,
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[11px] text-muted-foreground">{quota.label}</p>
      <Link
        href="/settings/billing"
        onClick={onNavigate}
        className="inline-block text-[11.5px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
      >
        {isInactive ? "Resume plan →" : "Manage plan →"}
      </Link>
    </div>
  );
}

function SidebarBody({
  collapsed,
  quota,
  onToggleCollapse,
  onNavigate,
  showCollapseToggle,
  dark,
  toggleTheme,
}: {
  collapsed: boolean;
  quota: SidebarQuota | null;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  showCollapseToggle: boolean;
  dark: boolean;
  toggleTheme: () => void;
}) {
  const isClient = useIsClient();

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-sidebar [font-family:var(--font-geist-sans)]">
      {/* Unified compact workspace switcher header (50px tall, Reference 1 layout) */}
      <div
        className={cn(
          "flex h-[54px] shrink-0 items-center",
          collapsed ? "justify-center px-2" : "justify-between gap-1 pl-3",
          showCollapseToggle ? "pr-2" : "pr-12",
        )}
      >
        {!collapsed && (
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <Link
              href="/dashboard"
              onClick={onNavigate}
              aria-label="Unscrib dashboard"
              className="flex size-7 shrink-0 items-center justify-center rounded-[6px] border border-border bg-background"
            >
              <LogoMark className="size-4 dark:[&_path]:fill-indigo-300" />
            </Link>
            <div className="min-w-0 flex-1 truncate rounded-md focus-within:ring-2 focus-within:ring-blue-500">
              {isClient ? (
                <OrganizationSwitcher
                  hidePersonal={true}
                  afterCreateOrganizationUrl="/dashboard"
                  afterSelectOrganizationUrl="/dashboard"
                  appearance={{
                    elements: {
                      rootBox: "w-full! min-w-0! max-w-full!",
                      organizationSwitcherTrigger:
                        "flex! h-8! w-full! min-w-0! max-w-full! items-center! justify-between! gap-1! rounded-md! px-1.5! hover:bg-sidebar-accent! [&>*:first-child]:min-w-0! [&>*:first-child]:overflow-hidden!",
                      organizationPreview:
                        "min-w-0! flex-1! gap-0! overflow-hidden!",
                      organizationPreviewAvatarBox: "hidden!",
                      organizationPreviewTextContainer:
                        "min-w-0! max-w-full! overflow-hidden!",
                      organizationPreviewMainIdentifier:
                        "block! truncate! text-[13px]! font-semibold! text-neutral-900!",
                      organizationSwitcherTriggerIcon:
                        "size-3.5! shrink-0! text-neutral-500!",
                    },
                  }}
                />
              ) : (
                <span className="block truncate px-1.5 text-[13px] font-semibold text-foreground">
                  Unscrib
                </span>
              )}
            </div>
          </div>
        )}

        {showCollapseToggle && onToggleCollapse ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-expanded={!collapsed}
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-[6px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D52E6]/35"
                />
              }
            >
              {collapsed ? (
                <PanelLeftOpen className="size-[15px]" strokeWidth={1.7} />
              ) : (
                <PanelLeftClose className="size-[15px]" strokeWidth={1.7} />
              )}
            </TooltipTrigger>
            <TooltipContent
              side={collapsed ? "right" : "bottom"}
              sideOffset={6}
              className="bg-primary text-xs text-primary-foreground"
            >
              {collapsed ? "Expand sidebar" : "Collapse sidebar"}
            </TooltipContent>
          </Tooltip>
        ) : (
          collapsed && (
            <Link
              href="/dashboard"
              onClick={onNavigate}
              aria-label="Unscrib dashboard"
              className="flex size-7 items-center justify-center rounded-[6px] border border-border bg-background"
            >
              <LogoMark className="size-4 dark:[&_path]:fill-indigo-300" />
            </Link>
          )
        )}
      </div>

      {/* Primary navigation groups separated by quiet dividers */}
      <nav
        aria-label="Workspace navigation"
        className="min-h-fit flex-1 px-2 pt-2 pb-4"
      >
        <Suspense fallback={<NavSkeleton collapsed={collapsed} />}>
          <NavGroup
            items={primaryItems}
            collapsed={collapsed}
            pendingCount={quota?.needsReviewCount}
            onNavigate={onNavigate}
          />
          <div className="my-2.5 border-t border-border" />
          <NavGroup
            items={managementItems}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        </Suspense>
      </nav>

      {/* Bottom Plan Usage + Settings + Account */}
      <div className="shrink-0 px-2 pb-2.5">
        {quota && (
          <div className="mb-2">
            <PlanUsage
              quota={quota}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          </div>
        )}

        <div className="mb-2 border-t border-border" />

        <Suspense fallback={<NavSkeleton collapsed={collapsed} />}>
          <NavGroup
            items={settingsItems}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        </Suspense>

        <button
          type="button"
          role="switch"
          aria-label="Dark mode"
          aria-checked={dark}
          title={collapsed ? "Dark mode" : undefined}
          onClick={toggleTheme}
          className={cn(
            "mt-0.5 flex h-8 w-full items-center rounded-lg text-[13px] text-sidebar-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring",
            collapsed ? "justify-center" : "gap-2.5 px-2.5",
          )}
        >
          {dark ? (
            <Sun size={15} />
          ) : (
            <MoonIcon className="size-[15px] shrink-0" strokeWidth={1.7} />
          )}
          {!collapsed && (
            <>
              Dark mode
              <span
                aria-hidden
                className={cn(
                  "ml-auto flex h-4 w-7 rounded-full p-0.5",
                  dark ? "bg-blue-500" : "bg-neutral-300",
                )}
              >
                <span
                  className={cn(
                    "size-3 rounded-full bg-white shadow-sm motion-safe:transition-transform",
                    dark && "translate-x-3",
                  )}
                />
              </span>
            </>
          )}
        </button>
        <div className="mt-2.5 border-t border-border pt-2.5">
          <div
            className={cn(
              "flex min-h-8 min-w-0 items-center overflow-hidden",
              collapsed ? "justify-center" : "px-1.5",
            )}
          >
            {isClient ? (
              <UserButton
                showName={!collapsed}
                appearance={{
                  elements: {
                    rootBox: "min-w-0! max-w-full! w-full!",
                    userButtonBox: collapsed
                      ? ""
                      : "w-full! min-w-0! flex-row-reverse! justify-end! gap-2! overflow-hidden!",
                    userButtonTrigger:
                      "h-9! w-full! min-w-0! rounded-md! px-1! hover:bg-sidebar-accent!",
                    userButtonAvatarBox: "size-6! shrink-0!",
                    userButtonOuterIdentifier:
                      "block! min-w-0! truncate! text-[13px]! font-medium! text-neutral-900!",
                  },
                }}
              />
            ) : (
              <div className="size-6 rounded-full bg-neutral-200" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MainContentFrame({
  fullBleed,
  children,
}: {
  fullBleed?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const useFullBleed = fullBleed || pathname === "/dashboard";

  if (useFullBleed) {
    return <div className="w-full">{children}</div>;
  }

  return (
    <div className="workspace-content w-full min-w-0 px-4 pb-8 sm:px-5 [overflow-wrap:anywhere]">
      {children}
    </div>
  );
}

export function AppShell({
  expectedOrg,
  initialDark = true,
  quota,
  fullBleed,
  children,
}: {
  quota: SidebarQuota | null;
  expectedOrg: string;
  initialDark?: boolean;
  fullBleed?: boolean;
  children: React.ReactNode;
}) {
  const collapsed = React.useSyncExternalStore(
    subscribeCollapsed,
    getCollapsedSnapshot,
    getServerCollapsedSnapshot,
  );
  const path = usePathname();
  const router = useRouter();
  React.useEffect(()=>{
    if(path!=="/dashboard") return;
    try {
      if(sessionStorage.getItem("unscrib-refresh-dashboard")){
        sessionStorage.removeItem("unscrib-refresh-dashboard");
        router.refresh();
      }
    } catch { router.refresh(); }
  },[path,router]);
  const [dark, setDark] = React.useState(initialDark);
  // Portaled menus, Clerk dialogs and the mobile drawer inherit from body.
  React.useLayoutEffect(() => {
    document.body.classList.toggle("dark", dark);
    return () => {
      document.body.classList.remove("dark");
    };
  }, [dark]);

  function toggleTheme() {
    document.cookie =
      "unscrib-theme=" +
      (dark ? "light" : "dark") +
      "; Path=/; Max-Age=31536000; SameSite=Lax";
    document.documentElement.dataset.shell=dark?"light":"dark";
    setDark(!dark);
  }

  const [mobileOpen, setMobileOpen] = React.useState(false);
  const auth = useAuth();
  const changed = auth.isLoaded && auth.orgId !== expectedOrg;
  React.useEffect(() => {
    if (changed) window.location.replace("/dashboard");
  }, [changed]);
  if (changed)
    return (
      <div role="status" className="p-4 text-xs">
        Switching workspace…
      </div>
    );

  return (
    <TooltipProvider delay={350}>
<Toaster/>
      <div
        className={cn(
          "min-h-dvh bg-sidebar text-foreground lg:py-2 lg:pr-2 [--font-sans:var(--font-geist-sans)] [font-family:var(--font-geist-sans)]",
          dark && "dark",
        )}
      >
        {/* Mobile Top Bar + Accessible Sheet Drawer */}
        <header className="sticky top-0 z-30 flex h-[50px] items-center justify-between border-b border-border bg-sidebar px-4 lg:hidden">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-[14px] font-semibold tracking-tight text-foreground"
          >
            <span className="flex size-6 items-center justify-center rounded-[5px] border border-border bg-background">
              <LogoMark className="size-3.5 dark:[&_path]:fill-indigo-300" />
            </span>
            <span>Unscrib</span>
          </Link>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              aria-label="Open navigation menu"
              className="inline-flex size-8 items-center justify-center rounded-[6px] border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D52E6]/35"
            >
              <Menu className="size-4" strokeWidth={1.7} />
            </SheetTrigger>
            <SheetContent
              side="left"
              showCloseButton={true}
              className="w-[280px] gap-0 border-r border-border bg-sidebar p-0 sm:max-w-[280px]"
            >
              <SheetHeader className="sr-only">
                <SheetTitle>Navigation menu</SheetTitle>
              </SheetHeader>
              <SidebarBody
                dark={dark}
                toggleTheme={toggleTheme}
                collapsed={false}
                quota={quota}
                showCollapseToggle={false}
                onNavigate={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>
        </header>

        {/* Desktop Collapsible Sidebar */}
        <aside
          className={cn(
            "hidden bg-sidebar pt-1 transition-[width] duration-200 ease-out lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:block motion-reduce:transition-none",
            collapsed ? "lg:w-[60px]" : "lg:w-[248px]",
          )}
        >
          <SidebarBody
            dark={dark}
            toggleTheme={toggleTheme}
            collapsed={collapsed}
            quota={quota}
            showCollapseToggle={true}
            onToggleCollapse={() => setCollapsedPref(!collapsed)}
          />
        </aside>

        {/* Main Content */}
        <main
          className={cn(
            "min-h-[calc(100dvh-50px)] bg-background lg:min-h-[calc(100dvh-1rem)] lg:overflow-clip lg:rounded-2xl lg:border lg:border-border lg:shadow-xs transition-[margin-left] duration-200 ease-out motion-reduce:transition-none",
            collapsed ? "lg:ml-[60px]" : "lg:ml-[248px]",
          )}
        >
          <Suspense
            fallback={
              <div className="w-full px-6 py-5">
                <div className="h-7 w-40 animate-pulse rounded-[6px] bg-muted" />
              </div>
            }
          >
            <MainContentFrame fullBleed={fullBleed}>
              {children}
            </MainContentFrame>
          </Suspense>
        </main>
      </div>
    </TooltipProvider>
  );
}

// Keep backwards-compatible named export if referenced anywhere else.
export { AppShell as AppSidebar };
