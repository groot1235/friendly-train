import { z } from "zod";

export const addExclusionsSchema = z.object({
  rawInput: z
    .string()
    .trim()
    .min(1, "Enter at least one email address or domain."),
  reason: z.string().trim().max(200, "Reason must be 200 characters or fewer.").optional(),
});

export const deleteExclusionSchema = z.object({
  exclusionId: z.string().uuid("Invalid exclusion ID."),
});

export type ParsedExclusionItem = {
  type: "email" | "domain";
  value: string;
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOMAIN_REGEX =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

export function normalizeDomain(input: string): string {
  let value = input.trim().toLowerCase();
  if (!value) return "";

  value = value.replace(/^https?:\/\//, "");
  value = value.split(/[/?#]/)[0] ?? "";
  value = value.replace(/:\d+$/, "");
  value = value.replace(/^www\./, "");
  value = value.replace(/\.+$/, "");

  return value;
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim().toLowerCase());
}

export function parseExclusionsInput(rawInput: string): {
  items: ParsedExclusionItem[];
  invalid: string[];
} {
  const tokens = rawInput
    .split(/[\r\n,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const items: ParsedExclusionItem[] = [];
  const invalid: string[] = [];

  for (const token of tokens) {
    const lower = token.toLowerCase();

    if (lower.includes("@")) {
      if (isValidEmail(lower)) {
        const key = `email:${lower}`;
        if (!seen.has(key)) {
          seen.add(key);
          items.push({ type: "email", value: lower });
        }
      } else {
        invalid.push(token);
      }
      continue;
    }

    const domain = normalizeDomain(lower);
    if (domain && DOMAIN_REGEX.test(domain)) {
      const key = `domain:${domain}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ type: "domain", value: domain });
      }
    } else {
      invalid.push(token);
    }
  }

  return { items, invalid };
}
