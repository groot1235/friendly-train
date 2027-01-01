import { ClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Manrope } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { AgentationToolbar } from "@/components/agentation-toolbar";

const manrope = Manrope({subsets:['latin'],variable:'--font-sans'});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase:new URL(process.env.NEXT_PUBLIC_APP_URL||"http://localhost:3000"),
  openGraph:{type:"website",siteName:"Unscrib",title:"Unscrib | Review cold email drafts",description:"Import a CSV, check public sources and approve drafts for copy or CSV export."},
  title: "Unscrib — Source-linked cold-email review queue",
  description:
    "Review cold email drafts with public sources. Copy approved emails or download your full campaign as CSV.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en" suppressHydrationWarning
      className={cn(
        "h-full scroll-smooth antialiased",
        geistSans.variable,
        geistMono.variable,
        "font-sans",
        manrope.variable
      )}
    >
      <head><script dangerouslySetInnerHTML={{__html: 'try{document.documentElement.dataset.shell=document.cookie.split("; ").includes("unscrib-theme=light")?"light":"dark"}catch{}'}} /></head>
      <body className="min-h-full flex flex-col">
        <ClerkProvider appearance={{ theme: shadcn }}>
          {children}
          {process.env.NODE_ENV === "development" && <AgentationToolbar />}
        </ClerkProvider>
      </body>
    </html>
  );
}
