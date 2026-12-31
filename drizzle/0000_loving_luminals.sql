CREATE TYPE "public"."campaign_status" AS ENUM('draft', 'cleaning', 'researching', 'ready', 'pushed');--> statement-breakpoint
CREATE TYPE "public"."exclusion_status" AS ENUM('kept', 'dropped');--> statement-breakpoint
CREATE TYPE "public"."exclusion_type" AS ENUM('email', 'domain');--> statement-breakpoint
CREATE TYPE "public"."plan_status" AS ENUM('trial', 'active', 'paused', 'canceled');--> statement-breakpoint
CREATE TYPE "public"."research_status" AS ENUM('pending', 'researching', 'ready_for_review', 'no_source', 'failed');--> statement-breakpoint
CREATE TYPE "public"."review_status" AS ENUM('needs_review', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"offer" text NOT NULL,
	"icp" text NOT NULL,
	"tone_notes" text,
	"status" "campaign_status" DEFAULT 'draft' NOT NULL,
	"smartlead_campaign_id" text,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"kept_rows" integer DEFAULT 0 NOT NULL,
	"dropped_rows" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"lead_id" uuid NOT NULL,
	"claim" text,
	"source_url" text,
	"source_snippet" text,
	"source_verified_at" timestamp,
	"touch1" text DEFAULT '' NOT NULL,
	"touch2" text DEFAULT '' NOT NULL,
	"touch3" text DEFAULT '' NOT NULL,
	"touch4" text DEFAULT '' NOT NULL,
	"edited_by_user_id" text,
	"edited_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "drafts_lead_id_unique" UNIQUE("lead_id")
);
--> statement-breakpoint
CREATE TABLE "exclusions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"type" "exclusion_type" NOT NULL,
	"value" text NOT NULL,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"email" text NOT NULL,
	"first_name" text,
	"last_name" text,
	"company" text,
	"title" text,
	"website" text,
	"raw_row_json" jsonb,
	"exclusion_status" "exclusion_status" DEFAULT 'kept' NOT NULL,
	"exclusion_reason" text,
	"research_status" "research_status" DEFAULT 'pending' NOT NULL,
	"review_status" "review_status" DEFAULT 'needs_review' NOT NULL,
	"rejection_reason" text,
	"api_cost_cents" integer DEFAULT 0 NOT NULL,
	"pushed_to_smartlead_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_org_id" text NOT NULL,
	"plan_status" "plan_status" DEFAULT 'trial' NOT NULL,
	"monthly_quota" integer DEFAULT 50 NOT NULL,
	"dodo_customer_id" text,
	"dodo_subscription_id" text,
	"smartlead_api_key_encrypted" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_clerk_org_id_unique" UNIQUE("clerk_org_id")
);
--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exclusions" ADD CONSTRAINT "exclusions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaigns_workspace_id_idx" ON "campaigns" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "drafts_workspace_id_idx" ON "drafts" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "exclusions_workspace_id_idx" ON "exclusions" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "exclusions_workspace_type_value_unique_idx" ON "exclusions" USING btree ("workspace_id","type","value");--> statement-breakpoint
CREATE INDEX "leads_workspace_id_idx" ON "leads" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "leads_campaign_id_idx" ON "leads" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_campaign_email_unique_idx" ON "leads" USING btree ("campaign_id","email");