import { isValidEmail, normalizeDomain } from "@/lib/validators/exclusions";
import type { ColumnMapping, CsvRow } from "@/lib/validators/campaigns";

export type ExclusionReason =
  | "invalid_email"
  | "duplicate_email"
  | "suppressed_email"
  | "suppressed_domain"
  | "already_contacted"
  | "missing_website";

export interface ClassifiedLead {
  email: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  title: string | null;
  website: string | null;
  rawRowJson: Record<string, string>;
  exclusionStatus: "kept" | "dropped";
  exclusionReason: ExclusionReason | null;
}

export interface CleanupSummary {
  totalRows: number;
  keptRows: number;
  droppedRows: number;
  reasons: Partial<Record<ExclusionReason, number>>;
}

export interface ExclusionSets {
  emails: Set<string>;
  domains: Set<string>;
}

const FREE_EMAIL_PROVIDERS = new Set([
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "aol.com",
  "protonmail.com",
  "proton.me",
  "live.com",
  "msn.com",
  "gmx.com",
  "yandex.com",
]);

export const EXCLUSION_REASON_LABELS: Record<ExclusionReason, string> = {
  invalid_email: "Invalid email",
  duplicate_email: "Duplicate email",
  suppressed_email: "Suppressed email",
  suppressed_domain: "Suppressed domain",
  already_contacted: "Already contacted",
  missing_website: "Missing website",
};

function readCell(row: CsvRow, header?: string): string {
  if (!header) return "";
  const raw = row[header];
  return typeof raw === "string" ? raw.trim() : "";
}

function sanitizeRawRow(row: CsvRow): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = typeof value === "string" ? value : "";
  }
  return out;
}

export function classifyCsvLeads(
  rows: CsvRow[],
  mapping: ColumnMapping,
  existingEmails: Set<string>,
  exclusionSet: ExclusionSets
): { leads: ClassifiedLead[]; summary: CleanupSummary } {
  const seenEmails = new Set<string>();
  const leads: ClassifiedLead[] = [];
  const reasons: Partial<Record<ExclusionReason, number>> = {};
  let keptRows = 0;
  let droppedRows = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] ?? {};
    const rawEmail = readCell(row, mapping.email).toLowerCase();
    const firstName = readCell(row, mapping.firstName) || null;
    const lastName = readCell(row, mapping.lastName) || null;
    const company = readCell(row, mapping.company) || null;
    const title = readCell(row, mapping.title) || null;
    const rawWebsite = readCell(row, mapping.website);
    const websiteDomain = rawWebsite ? normalizeDomain(rawWebsite) : "";
    const website = websiteDomain || null;

    const emailDomain = rawEmail.includes("@")
      ? normalizeDomain(rawEmail.split("@")[1] ?? "")
      : "";

    let reason: ExclusionReason | null = null;

    if (!rawEmail || !isValidEmail(rawEmail)) {
      reason = "invalid_email";
    } else if (seenEmails.has(rawEmail)) {
      reason = "duplicate_email";
    } else if (exclusionSet.emails.has(rawEmail)) {
      reason = "suppressed_email";
    } else if (
      (emailDomain && exclusionSet.domains.has(emailDomain)) ||
      (websiteDomain && exclusionSet.domains.has(websiteDomain))
    ) {
      reason = "suppressed_domain";
    } else if (existingEmails.has(rawEmail)) {
      reason = "already_contacted";
    } else if (
      !websiteDomain &&
      (!emailDomain || FREE_EMAIL_PROVIDERS.has(emailDomain))
    ) {
      reason = "missing_website";
    }

    // Keep unique index safe on (campaignId, email) for invalid empty emails too.
    const storedEmail =
      rawEmail || `__invalid_row_${i + 1}__`;

    if (rawEmail && isValidEmail(rawEmail)) {
      seenEmails.add(rawEmail);
    }

    const exclusionStatus = reason ? "dropped" : "kept";
    if (reason) {
      droppedRows += 1;
      reasons[reason] = (reasons[reason] ?? 0) + 1;
    } else {
      keptRows += 1;
    }

    leads.push({
      email: storedEmail,
      firstName,
      lastName,
      company,
      title,
      website,
      rawRowJson: sanitizeRawRow(row),
      exclusionStatus,
      exclusionReason: reason,
    });
  }

  return {
    leads,
    summary: {
      totalRows: rows.length,
      keptRows,
      droppedRows,
      reasons,
    },
  };
}
