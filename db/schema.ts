import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const planStatusEnum = pgEnum("plan_status", [
  "trial",
  "active",
  "paused",
  "canceled",
]);

export const campaignStatusEnum = pgEnum("campaign_status", [
  "draft",
  "cleaning",
  "researching",
  "ready",
  "pushed",
]);

export const exclusionStatusEnum = pgEnum("exclusion_status", [
  "kept",
  "dropped",
]);

export const researchStatusEnum = pgEnum("research_status", [
  "pending",
  "researching",
  "ready_for_review",
  "no_source",
  "failed",
]);

export const reviewStatusEnum = pgEnum("review_status", [
  "needs_review",
  "approved",
  "rejected",
]);

export const exclusionTypeEnum = pgEnum("exclusion_type", ["email", "domain"]);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkOrgId: text("clerk_org_id").notNull().unique(),
  planStatus: planStatusEnum("plan_status").notNull().default("trial"),
  tier: text("tier").notNull().default("pro"),
  checkoutTier: text("checkout_tier"),
  monthlyQuota: integer("monthly_quota").notNull().default(50),
  dodoCustomerId: text("dodo_customer_id"),
  dodoSubscriptionId: text("dodo_subscription_id").unique(),
  periodStart: timestamp("period_start", { withTimezone: true }),
  periodEnd: timestamp("period_end", { withTimezone: true }),
  billingState: text("billing_state"),
  cancelScheduled: boolean("cancel_scheduled").notNull().default(false),
  billingRevision: integer("billing_revision").notNull().default(0),
  checkoutToken: uuid("checkout_token"),
  researchSpend: integer("research_spend").notNull().default(0),
  spendPeriod: timestamp("spend_period", { withTimezone: true }),
  checkoutUrl: text("checkout_url"),
  reconcileUsage: boolean("reconcile_usage").notNull().default(false),
  smartleadApiKeyEncrypted: text("smartlead_api_key_encrypted"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    offer: text("offer").notNull(),
    icp: text("icp").notNull(),
    toneNotes: text("tone_notes"),
    status: campaignStatusEnum("status").notNull().default("draft"),
    dispatchId: text("dispatch_id"),
    heartbeat: timestamp("heartbeat", { withTimezone: true }),
    smartleadCampaignId: text("smartlead_campaign_id"),
    totalRows: integer("total_rows").notNull().default(0),
    keptRows: integer("kept_rows").notNull().default(0),
    droppedRows: integer("dropped_rows").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("campaigns_workspace_id_idx").on(table.workspaceId)],
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    company: text("company"),
    title: text("title"),
    website: text("website"),
    rawRowJson: jsonb("raw_row_json").$type<Record<string, unknown>>(),
    exclusionStatus: exclusionStatusEnum("exclusion_status")
      .notNull()
      .default("kept"),
    exclusionReason: text("exclusion_reason"),
    researchStatus: researchStatusEnum("research_status")
      .notNull()
      .default("pending"),
    reviewStatus: reviewStatusEnum("review_status")
      .notNull()
      .default("needs_review"),
    rejectionReason: text("rejection_reason"),
    apiCostCents: integer("api_cost_cents").notNull().default(0),
    researchRun: text("research_run"),
    researchStage: text("research_stage"),
    pushToken: uuid("push_token"),
    pushDestination: text("push_destination"),
    pushedToSmartleadAt: timestamp("pushed_to_smartlead_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("leads_workspace_id_idx").on(table.workspaceId),
    index("leads_campaign_id_idx").on(table.campaignId),
    uniqueIndex("kept_campaign_email_idx")
      .on(table.campaignId, table.email)
      .where(sql`exclusion_status = 'kept'`),
    index("push_lookup_idx")
      .on(table.workspaceId, table.email)
      .where(sql`push_token is not null`),
    index("contacted_idx")
      .on(table.workspaceId, table.email)
      .where(sql`pushed_to_smartlead_at is not null`),
  ],
);

export const drafts = pgTable(
  "drafts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    leadId: uuid("lead_id")
      .notNull()
      .unique()
      .references(() => leads.id, { onDelete: "cascade" }),
    claim: text("claim"),
    sourceUrl: text("source_url"),
    sourceSnippet: text("source_snippet"),
    sourceVerifiedAt: timestamp("source_verified_at"),
    touch1: text("touch1").notNull().default(""),
    touch2: text("touch2").notNull().default(""),
    touch3: text("touch3").notNull().default(""),
    touch4: text("touch4").notNull().default(""),
    editedByUserId: text("edited_by_user_id"),
    editedAt: timestamp("edited_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("drafts_workspace_id_idx").on(table.workspaceId)],
);

export const exclusions = pgTable(
  "exclusions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    type: exclusionTypeEnum("type").notNull(),
    value: text("value").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("exclusions_workspace_id_idx").on(table.workspaceId),
    uniqueIndex("exclusions_workspace_type_value_unique_idx").on(
      table.workspaceId,
      table.type,
      table.value,
    ),
  ],
);

export type Workspace = typeof workspaces.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type Draft = typeof drafts.$inferSelect;
export type Exclusion = typeof exclusions.$inferSelect;

export const approvalUsage = pgTable(
  "approval_usage",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    leadId: uuid("lead_id")
      .primaryKey()
      .references(() => leads.id, { onDelete: "restrict" }),
    kind: text("kind").notNull(),
    periodStart: timestamp("period_start", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [index("usage_period_idx").on(t.workspaceId, t.kind, t.periodStart)],
);

export const billingEvents = pgTable("billing_events", {
  id: text("id").primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "restrict" }),
  processedAt: timestamp("processed_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

const mailboxOwner = () => ({
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "restrict" }),
  userId: text("user_id").notNull(),
  provider: text("provider").notNull(),
});
export const mailboxStates = pgTable("mailbox_states", {
  ...mailboxOwner(),
  state: text("state").primaryKey(),
  verifier: text("verifier").notNull(),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});
export const mailboxes = pgTable(
  "mailboxes",
  {
    ...mailboxOwner(),
    id: uuid("id").defaultRandom().primaryKey(),
    identity: text("identity").notNull(),
    credentials: text("credentials").notNull(),
    refreshUntil: timestamp("refresh_until", { withTimezone: true }),
  },
  (t) => [uniqueIndex("one_mailbox").on(t.workspaceId, t.userId, t.provider)],
);
export const mailboxWrites = pgTable(
  "mailbox_writes",
  {
    ...mailboxOwner(),
    id: uuid("id").defaultRandom().primaryKey(),
    mailbox: uuid("mailbox").notNull(),
    identity: text("identity").notNull(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "restrict" }),
    touch: integer("touch").notNull(),
    version: text("version").notNull(),
    subject: text("subject").notNull(),
    status: text("status").notNull().default("queued"),
    remoteId: text("remote_id"),
    changed: timestamp("changed", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("unique_mailbox_write").on(
      t.workspaceId,
      t.provider,
      t.identity,
      t.leadId,
      t.touch,
      t.version,
    ),
  ],
);
