import { z } from "zod";
export const providerSchema = z.enum(["gmail", "outlook"]);
export type Provider = z.infer<typeof providerSchema>;
export const callbackSchema = z.object({
  state: z.string().regex(/^[\w-]{43}$/),
  code: z.string().min(1).max(8192),
});
export const subjectSchema = z
  .string()
  .min(1)
  .max(120)
  .refine(
    (s) =>
      s === s.trim() && !/[\p{C}\p{Zl}\p{Zp}]|^\s*(?:re|fw|fwd)\s*:/iu.test(s),
  );
export const messageSchema = z.object({
  to: z
    .email()
    .max(254)
    .regex(/^[!-~]+$/),
  subject: subjectSchema,
  body: z
    .string()
    .min(1)
    .max(10000)
    .refine((s) => !!s.trim()),
});
export const saveSchema = z.object({
  campaignId: z.uuid(),
  mailbox: z.uuid(),
  touch: z.int().min(1).max(4),
  subject: subjectSchema,
  items: z
    .array(
      z.object({ id: z.uuid(), version: z.string().regex(/^[a-f0-9]{64}$/) }),
    )
    .min(1)
    .max(25),
});
export const writeTaskSchema = z.object({
  workspaceId: z.uuid(),
  operation: z.uuid(),
});
export const tokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive(),
  id_token: z.string().optional(),
});

export const previewSchema = saveSchema
  .pick({ campaignId: true, touch: true })
  .extend({ mailbox: z.uuid().nullable() });
