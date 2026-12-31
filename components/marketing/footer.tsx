import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";

const footerLinks = [
  { label: "Pricing", href: "/pricing" },
  { label: "Terms", href: "/terms" },
  { label: "Privacy", href: "/privacy" },
  { label: "Refund Policy", href: "/refund" },
];

export function Footer() {
  return (
    <footer className="border-t border-border bg-[#F7F8FA]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="space-y-1.5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-foreground"
          >
            <LogoMark className="size-5" />
            <span>Unscrib</span>
          </Link>
          <p className="text-sm text-muted-foreground">
            Source-linked cold-email review queue. Nothing sends without you.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {footerLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
          <a
            href="mailto:support@unscrib.com"
            className="font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            support@unscrib.com
          </a>
        </div>
      </div>

      <div className="border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>© 2026 Unscrib. All rights reserved.</p>
          <p>Export your leads, drafts, and source URLs to CSV anytime.</p>
        </div>
      </div>
    </footer>
  );
}
