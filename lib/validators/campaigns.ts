import { z } from "zod";

export const MAX_CSV_BYTES = 1024 * 1024;
export const MAX_CSV_UPLOAD_ROWS = 2000;

export const campaignContextSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Campaign name must be at least 2 characters.")
    .max(120, "Campaign name must be 120 characters or fewer."),
  offer: z
    .string()
    .trim()
    .min(10, "Describe your offer in at least 10 characters.")
    .max(500, "Offer must be 500 characters or fewer."),
  icp: z
    .string()
    .trim()
    .min(5, "Describe your target ICP in at least 5 characters.")
    .max(300, "ICP must be 300 characters or fewer."),
  toneNotes: z
    .string()
    .trim()
    .max(500, "Tone notes must be 500 characters or fewer.")
    .optional(),
});

export const columnMappingSchema = z.object({
  email: z.string().trim().min(1, "Email column mapping is required."),
  firstName: z.string().trim().optional(),
  lastName: z.string().trim().optional(),
  company: z.string().trim().optional(),
  title: z.string().trim().optional(),
  website: z.string().trim().optional(),
});

export const csvRowSchema = z.record(
  z.string(),
  z.string().nullable().optional(),
);

export const createCampaignWithLeadsSchema = z
  .object({
    context: campaignContextSchema,
    mapping: columnMappingSchema,
    rows: z
      .array(csvRowSchema)
      .min(1, "Upload a CSV with at least 1 lead row.")
      .max(
        MAX_CSV_UPLOAD_ROWS,
        `Maximum ${MAX_CSV_UPLOAD_ROWS} rows per CSV upload.`,
      ),
  })
  .refine(
    ({ mapping, rows }) =>
      rows.every((row) => Object.hasOwn(row, mapping.email)),
    "Choose an existing email column.",
  )
  .refine(
    ({ rows }) =>
      new TextEncoder().encode(JSON.stringify(rows)).length <=
      3 * MAX_CSV_BYTES,
    "CSV data exceeds 3 MB after parsing. Split the file.",
  );

export const campaignIdSchema = z.string().uuid("Invalid campaign ID.");

export type CampaignContextInput = z.infer<typeof campaignContextSchema>;
export type ColumnMapping = z.infer<typeof columnMappingSchema>;
export type CsvRow = z.infer<typeof csvRowSchema>;
