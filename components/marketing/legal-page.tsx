import { Navbar } from "@/components/marketing/navbar";
import { Footer } from "@/components/marketing/footer";

interface LegalPageProps {
  title: string;
  effectiveDate: string;
  summary: string;
  children: React.ReactNode;
}

export function LegalPage({
  title,
  effectiveDate,
  summary,
  children,
}: LegalPageProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="flex-1">
        <div className="border-b border-border bg-[#F7F8FA]">
          <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
            <p className="font-mono text-xs text-muted-foreground">
              Last updated: {effectiveDate}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {title}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              {summary}
            </p>
          </div>
        </div>

        <article className="mx-auto max-w-3xl space-y-10 px-4 py-12 text-sm leading-relaxed text-muted-foreground sm:px-6 sm:py-16 lg:px-8 [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-foreground [&_li]:pl-1 [&_p+p]:mt-3 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
          {children}
        </article>
      </main>
      <Footer />
    </div>
  );
}
