"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { ArrowLeft, ArrowRight, Check, Upload } from "lucide-react";
import { cn } from "cn";
import { createCampaignAction } from "@/app/(app)/campaigns/new/actions";
import {
  classifyCsvLeads,
  EXCLUSION_REASON_LABELS,
  type ExclusionReason,
} from "@/lib/csv-cleanup";
import {
  campaignContextSchema,
  MAX_CSV_BYTES,
  MAX_CSV_UPLOAD_ROWS,
  type CampaignContextInput,
  type ColumnMapping,
  type CsvRow,
} from "@/lib/validators/campaigns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

interface NewCampaignWizardProps {
  excludedEmails: string[];
  excludedDomains: string[];
  alreadyContactedEmails: string[];
}

const MAPPING_FIELDS: Array<{
  key: keyof ColumnMapping;
  label: string;
  required?: boolean;
  guesses: string[];
}> = [
  {
    key: "email",
    label: "Email",
    required: true,
    guesses: ["email", "email_address", "work_email", "e-mail"],
  },
  {
    key: "firstName",
    label: "First Name",
    guesses: ["first_name", "firstname", "first"],
  },
  {
    key: "lastName",
    label: "Last Name",
    guesses: ["last_name", "lastname", "last"],
  },
  {
    key: "company",
    label: "Company",
    guesses: ["company", "company_name", "organization", "account"],
  },
  {
    key: "title",
    label: "Job Title",
    guesses: ["title", "job_title", "role", "position"],
  },
  {
    key: "website",
    label: "Website / Domain",
    guesses: ["website", "domain", "company_url", "company_website", "url"],
  },
];

function guessColumnMapping(headers: string[]): ColumnMapping {
  const normalized = headers.map((header) => ({
    raw: header,
    key: header
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_"),
  }));

  const findMatch = (guesses: string[]) => {
    for (const guess of guesses) {
      const exact = normalized.find((h) => h.key === guess);
      if (exact) return exact.raw;
    }
    for (const guess of guesses) {
      const partial = normalized.find((h) => h.key.includes(guess));
      if (partial) return partial.raw;
    }
    return "";
  };

  return {
    email: findMatch(MAPPING_FIELDS[0].guesses),
    firstName: findMatch(MAPPING_FIELDS[1].guesses),
    lastName: findMatch(MAPPING_FIELDS[2].guesses),
    company: findMatch(MAPPING_FIELDS[3].guesses),
    title: findMatch(MAPPING_FIELDS[4].guesses),
    website: findMatch(MAPPING_FIELDS[5].guesses),
  };
}

const STEP_LABELS = ["1. Context", "2. Upload CSV", "3. Preview"];

export function NewCampaignWizard({
  excludedEmails,
  excludedDomains,
  alreadyContactedEmails,
}: NewCampaignWizardProps) {
  const router = useRouter();
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [context, setContext] = React.useState<CampaignContextInput>({
    name: "",
    offer: "",
    icp: "",
    toneNotes: "",
  });
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [rows, setRows] = React.useState<CsvRow[]>([]);
  const [mapping, setMapping] = React.useState<ColumnMapping>({
    email: "",
    firstName: "",
    lastName: "",
    company: "",
    title: "",
    website: "",
  });
  const [isDragging, setIsDragging] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const exclusionSets = React.useMemo(
    () => ({
      emails: new Set(excludedEmails),
      domains: new Set(excludedDomains),
    }),
    [excludedEmails, excludedDomains],
  );

  const contactedSet = React.useMemo(
    () => new Set(alreadyContactedEmails),
    [alreadyContactedEmails],
  );

  const previewResult = React.useMemo(() => {
    if (rows.length === 0 || !mapping.email) return null;
    return classifyCsvLeads(rows, mapping, contactedSet, exclusionSets);
  }, [rows, mapping, contactedSet, exclusionSets]);

  const parseFile = (file: File) => {
    setError(null);

    setHeaders([]);
    setRows([]);
    setFileName("");
    if (file.size > MAX_CSV_BYTES) {
      setError("CSV must be 1 MB or smaller.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Please upload a .csv file.");
      return;
    }

    Papa.parse<Record<string, string>>(file, {
      header: true,
      delimiter: ",",
      transformHeader: (h) => h.trim(),
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0) {
          setError(`Could not parse CSV: ${results.errors[0].message}`);
          return;
        }

        if (
          results.meta.renamedHeaders ||
          results.meta.fields?.some((h) => !h)
        ) {
          setError("Use unique, nonempty CSV headers.");
          return;
        }
        const parsedHeaders = results.meta.fields?.filter(Boolean) ?? [];
        if (parsedHeaders.length === 0 || results.data.length === 0) {
          setError("The CSV file appears empty or missing column headers.");
          return;
        }

        if (results.data.length > MAX_CSV_UPLOAD_ROWS) {
          setError(
            `This file has ${results.data.length} rows. Maximum is ${MAX_CSV_UPLOAD_ROWS} rows per upload.`,
          );
          return;
        }

        setFileName(file.name);
        setHeaders(parsedHeaders);
        setRows(results.data);
        setMapping(guessColumnMapping(parsedHeaders));
      },
      error: (err) => {
        setError(`Could not read CSV file: ${err.message}`);
      },
    });
  };

  const [attempted, setAttempted] = React.useState(false);
  const validation = campaignContextSchema.safeParse(context);
  const errors = attempted
    ? validation.error?.flatten().fieldErrors
    : undefined;
  const handleStep1Next = () => {
    setError(null);
    setAttempted(true);
    if (!validation.success) {
      const field = validation.error.issues[0].path[0];
      document
        .getElementById(
          "campaign-" + (field === "toneNotes" ? "tone" : String(field)),
        )
        ?.focus();
      return;
    }
    setStep(2);
  };

  const handleStep2Next = () => {
    setError(null);
    if (rows.length === 0) {
      setError("Upload a CSV file before continuing.");
      return;
    }
    if (!mapping.email) {
      setError("Select which CSV column contains the email address.");
      return;
    }
    setStep(3);
  };

  const handleCreateCampaign = () => {
    setError(null);
    startTransition(async () => {
      const result = await createCampaignAction({
        context: {
          name: context.name,
          offer: context.offer,
          icp: context.icp,
          toneNotes: context.toneNotes?.trim() || undefined,
        },
        mapping: {
          email: mapping.email,
          firstName: mapping.firstName || undefined,
          lastName: mapping.lastName || undefined,
          company: mapping.company || undefined,
          title: mapping.title || undefined,
          website: mapping.website || undefined,
        },
        rows,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      router.push(`/campaigns/${result.campaignId}`);
    });
  };

  const reasonEntries = previewResult
    ? (Object.entries(previewResult.summary.reasons) as Array<
        [ExclusionReason, number]
      >)
    : [];

  return (
    <div className="space-y-4">
      {/* Stepper */}
      <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-50 p-0.5">
        {STEP_LABELS.map((label, idx) => {
          const stepNumber = (idx + 1) as 1 | 2 | 3;
          const active = step === stepNumber;
          const done = step > stepNumber;
          return (
            <div
              key={label}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium",
                active &&
                  "bg-background text-neutral-900 shadow-sm ring-1 ring-neutral-200",
                done && "text-emerald-700 dark:text-emerald-300",
                !active && !done && "text-neutral-500",
              )}
            >
              {done && <Check className="size-3.5" />}
              <span>{label}</span>
            </div>
          );
        })}
      </div>

      {step === 3 && error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 px-4 py-3 text-sm font-medium text-rose-800 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Step 1: Context */}
      {step === 1 && (
        <Card className="border border-border bg-card ring-0">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">
              Campaign context
            </CardTitle>
            <CardDescription>
              Give Unscrib the offer and audience details used when drafting
              your source-linked cold emails.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="campaign-name">Campaign name</Label>
              <Input
                id="campaign-name"
                value={context.name}
                onChange={(e) =>
                  setContext((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="e.g. Q1 SaaS VPs Hiring AEs"
                aria-invalid={!!errors?.name}
                aria-describedby={
                  errors?.name ? "campaign-name-error" : undefined
                }
              />
              {errors?.name && (
                <p
                  id="campaign-name-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.name[0]}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="campaign-offer">1-sentence offer</Label>
              <Textarea
                id="campaign-offer"
                value={context.offer}
                onChange={(e) =>
                  setContext((prev) => ({ ...prev, offer: e.target.value }))
                }
                placeholder="We help B2B sales teams verify every AI-drafted cold email against a live public source URL before sending."
                className="min-h-20"
                aria-invalid={!!errors?.offer}
                aria-describedby={
                  errors?.offer ? "campaign-offer-error" : undefined
                }
              />
              {errors?.offer && (
                <p
                  id="campaign-offer-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.offer[0]}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="campaign-icp">Target ICP</Label>
              <Input
                id="campaign-icp"
                value={context.icp}
                onChange={(e) =>
                  setContext((prev) => ({ ...prev, icp: e.target.value }))
                }
                placeholder="e.g. VP Sales or Head of Growth at 15–150 person B2B SaaS"
                aria-invalid={!!errors?.icp}
                aria-describedby={
                  errors?.icp ? "campaign-icp-error" : undefined
                }
              />
              {errors?.icp && (
                <p
                  id="campaign-icp-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.icp[0]}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="campaign-tone">Tone notes (optional)</Label>
              <Textarea
                id="campaign-tone"
                value={context.toneNotes ?? ""}
                onChange={(e) =>
                  setContext((prev) => ({ ...prev, toneNotes: e.target.value }))
                }
                placeholder="e.g. Concise, plain-spoken, no hype words or fake flattery."
                className="min-h-20"
                aria-invalid={!!errors?.toneNotes}
                aria-describedby={
                  errors?.toneNotes ? "campaign-tone-error" : undefined
                }
              />
              {errors?.toneNotes && (
                <p
                  id="campaign-tone-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.toneNotes[0]}
                </p>
              )}
            </div>
          </CardContent>
          <CardFooter className="justify-end border-t border-border bg-muted/40 py-4">
            <Button type="button" onClick={handleStep1Next}>
              Continue to upload
              <ArrowRight className="ml-1 size-4" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Step 2: Upload CSV */}
      {step === 2 && (
        <Card className="border border-border bg-card ring-0">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">
              Upload CSV &amp; map columns
            </CardTitle>
            <CardDescription>
              Email is required. First name, last name, company, job title and
              website are optional. Up to {MAX_CSV_UPLOAD_ROWS} rows and 1 MB.{" "}
              <a className="underline" download href="/unscrib-sample.csv">
                Download CSV template
              </a>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) parseFile(dropped);
              }}
              className={cn(
                "flex focus-within:ring-2 focus-within:ring-ring [overflow-wrap:anywhere] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
                isDragging
                  ? "border-foreground bg-muted/60"
                  : "border-border bg-neutral-50/70 hover:bg-muted/40",
              )}
            >
              <Upload className="size-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium text-foreground">
                {fileName
                  ? `${fileName} (${rows.length} rows loaded)`
                  : "Drop your CSV here or click to browse"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Include a header row with unique column names.
              </p>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) parseFile(selected);
                  e.target.value = "";
                }}
              />
            </label>
            {error && !rows.length && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              We skip repeated email addresses, excluded emails and domains, and
              previously contacted leads during research. You can check the
              reasons before saving. All rows remain in your export.
            </p>

            {headers.length > 0 && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Column mapping
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Confirm which CSV header maps to each lead field.
                  </p>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {MAPPING_FIELDS.map((field) => (
                      <div key={field.key} className="space-y-1.5">
                        <Label htmlFor={`map-${field.key}`} className="text-xs">
                          {field.label}
                          {field.required && (
                            <span className="text-destructive">*</span>
                          )}
                        </Label>
                        <NativeSelect
                          id={`map-${field.key}`}
                          className="w-full"
                          value={mapping[field.key] ?? ""}
                          aria-invalid={!!(field.required && error)}
                          onChange={(e) => {
                            if (field.required) setError(null);
                            setMapping((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }));
                          }}
                        >
                          <NativeSelectOption value="">
                            {field.required ? "Select column..." : "— Ignore —"}
                          </NativeSelectOption>
                          {headers.map((header) => (
                            <NativeSelectOption key={header} value={header}>
                              {header}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                        {field.required && error && (
                          <p role="alert" className="text-xs text-destructive">
                            {error}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">
                    Sample preview (first 5 rows)
                  </h3>
                  <div className="overflow-hidden rounded-lg border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-border hover:bg-transparent">
                          {headers.slice(0, 6).map((header) => (
                            <TableHead key={header} className="text-xs">
                              {header}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.slice(0, 5).map((row, idx) => (
                          <TableRow key={idx} className="border-border">
                            {headers.slice(0, 6).map((header) => (
                              <TableCell
                                key={header}
                                className="max-w-[180px] truncate text-xs text-muted-foreground"
                              >
                                {row[header] || "—"}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="flex-wrap gap-2 justify-between border-t border-border bg-muted/40 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
            >
              <ArrowLeft className="mr-1 size-4" />
              Back
            </Button>
            <Button type="button" onClick={handleStep2Next}>
              Preview cleanup
              <ArrowRight className="ml-1 size-4" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Step 3: Cleanup Preview */}
      {step === 3 && previewResult && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="border border-border bg-card ring-0">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wider">
                  Total Rows
                </CardDescription>
                <CardTitle className="text-2xl font-bold tabular-nums">
                  {previewResult.summary.totalRows}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card className="border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/15 ring-0">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Kept
                </CardDescription>
                <CardTitle className="text-2xl font-bold text-emerald-900 dark:text-emerald-300 tabular-nums">
                  {previewResult.summary.keptRows}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card className="border border-border bg-card ring-0">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs uppercase tracking-wider">
                  Dropped
                </CardDescription>
                <CardTitle className="text-2xl font-bold tabular-nums">
                  {previewResult.summary.droppedRows}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          {reasonEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-4">
              <span className="mr-1 text-xs font-medium text-muted-foreground">
                Dropped breakdown:
              </span>
              {reasonEntries.map(([reason, count]) => (
                <Badge
                  key={reason}
                  variant="outline"
                  className="border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300"
                >
                  {EXCLUSION_REASON_LABELS[reason]}: {count}
                </Badge>
              ))}
            </div>
          )}

          <Card className="border border-border bg-card ring-0">
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="text-sm font-semibold">
                Cleanup preview
              </CardTitle>
              <CardDescription>
                Showing up to 25 rows. We check exclusions and duplicates again
                when you save.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="px-5">Email</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead>Website</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="px-5">Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewResult.leads.slice(0, 25).map((lead, idx) => (
                    <TableRow
                      key={`${lead.email}-${idx}`}
                      className="border-border"
                    >
                      <TableCell className="px-5 font-mono text-xs text-foreground">
                        {lead.email.startsWith("__invalid_row_")
                          ? "(empty)"
                          : lead.email}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {lead.company || "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {lead.website || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            "capitalize",
                            lead.exclusionStatus === "kept"
                              ? "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                              : "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300",
                          )}
                        >
                          {lead.exclusionStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-5 text-xs text-muted-foreground">
                        {lead.exclusionReason
                          ? EXCLUSION_REASON_LABELS[lead.exclusionReason]
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            <CardFooter className="flex-wrap gap-2 justify-between border-t border-border bg-muted/40 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError(null);
                  setStep(2);
                }}
                disabled={isPending}
              >
                <ArrowLeft className="mr-1 size-4" />
                Back
              </Button>
              <Button
                type="button"
                onClick={handleCreateCampaign}
                disabled={isPending}
              >
                {isPending
                  ? "Creating Campaign..."
                  : `Create campaign (${previewResult.summary.keptRows} Leads)`}
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}
    </div>
  );
}
