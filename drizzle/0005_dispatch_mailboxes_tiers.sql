CREATE TABLE "mailbox_states" (
	"workspace_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"state" text PRIMARY KEY NOT NULL,
	"verifier" text NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mailbox_writes" (
	"workspace_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mailbox" uuid NOT NULL,
	"identity" text NOT NULL,
	"lead_id" uuid NOT NULL,
	"touch" integer NOT NULL,
	"version" text NOT NULL,
	"subject" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"remote_id" text,
	"changed" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mailboxes" (
	"workspace_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identity" text NOT NULL,
	"credentials" text NOT NULL,
	"refresh_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "dispatch_id" text;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "heartbeat" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "tier" text DEFAULT 'pro' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "checkout_tier" text;--> statement-breakpoint
ALTER TABLE "mailbox_states" ADD CONSTRAINT "mailbox_states_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mailbox_writes" ADD CONSTRAINT "mailbox_writes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mailbox_writes" ADD CONSTRAINT "mailbox_writes_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mailboxes" ADD CONSTRAINT "mailboxes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unique_mailbox_write" ON "mailbox_writes" USING btree ("workspace_id","provider","identity","lead_id","touch","version");--> statement-breakpoint
CREATE UNIQUE INDEX "one_mailbox" ON "mailboxes" USING btree ("workspace_id","user_id","provider");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION workspace_allowance(w workspaces, at_time timestamptz)
RETURNS TABLE(used int, capacity int, available boolean)
LANGUAGE sql STABLE AS $$
 SELECT count(*)::int, CASE WHEN w.plan_status='trial' THEN 50 WHEN w.tier='starter' THEN 250 ELSE 1000 END,
 NOT w.reconcile_usage AND (w.plan_status='trial' OR
   (w.plan_status='active' AND w.period_start IS NOT NULL AND w.period_end IS NOT NULL
    AND w.period_start <= at_time AND at_time < w.period_end))
 FROM approval_usage u WHERE u.workspace_id=w.id AND
 ((w.plan_status='trial' AND u.kind='trial') OR
  (w.plan_status<>'trial' AND u.kind='paid' AND u.period_start=w.period_start))
$$;
--> statement-breakpoint
CREATE FUNCTION apply_tier_billing(wid uuid, revision int, delivery text, sub text, customer text,
 token text, state text, starts timestamptz, ends timestamptz, scheduled boolean, next_tier text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE w workspaces; plan plan_status;
BEGIN
 SELECT * INTO STRICT w FROM workspaces WHERE id=wid FOR UPDATE;
 IF EXISTS(SELECT FROM billing_events WHERE id=delivery AND workspace_id=wid) THEN RETURN true; END IF;
 IF next_tier IS NULL OR next_tier NOT IN ('starter','pro') OR (w.dodo_subscription_id IS DISTINCT FROM sub AND coalesce(w.checkout_tier,'pro')<>next_tier) THEN RETURN false; END IF;
 IF w.billing_revision<>revision THEN RETURN false; END IF;
 IF w.dodo_subscription_id IS DISTINCT FROM sub AND
    (w.checkout_token IS NULL OR token IS DISTINCT FROM w.checkout_token::text) THEN
   RAISE EXCEPTION 'Subscription mismatch';
 END IF;
 IF w.dodo_customer_id IS NOT NULL AND w.dodo_customer_id IS DISTINCT FROM customer THEN
   RAISE EXCEPTION 'Customer mismatch';
 END IF;
 IF starts IS NOT NULL AND (ends IS NULL OR ends<=starts OR starts<w.period_start) THEN RETURN false; END IF;
 IF state='active' AND starts IS NULL THEN RETURN false; END IF;
 plan := CASE WHEN state='active' THEN 'active' WHEN state IN ('cancelled','expired','failed') THEN 'canceled' ELSE 'paused' END;
 -- An extension of an overlapping paid window cannot mint a second allowance.
 UPDATE workspaces SET plan_status=plan, tier=next_tier, monthly_quota=CASE WHEN next_tier='starter' THEN 250 ELSE 1000 END, billing_state=state,
 period_start=CASE WHEN starts IS NULL OR starts<w.period_end THEN w.period_start ELSE starts END,
 period_end=coalesce(ends,w.period_end), cancel_scheduled=scheduled,
 billing_revision=revision+1, dodo_subscription_id=sub, dodo_customer_id=customer,
 checkout_token=CASE WHEN w.dodo_subscription_id=sub THEN checkout_token END,
 checkout_url=CASE WHEN w.dodo_subscription_id=sub THEN checkout_url END,
 updated_at=now() AT TIME ZONE 'UTC' WHERE id=wid;
 INSERT INTO billing_events(id,workspace_id) VALUES(delivery,wid);
 RETURN true;
END $$;

--> statement-breakpoint
-- Keep older reconciliation clients on the existing tier.
CREATE OR REPLACE FUNCTION apply_billing(wid uuid, revision int, delivery text, sub text, customer text,
 token text, state text, starts timestamptz, ends timestamptz, scheduled boolean)
RETURNS boolean LANGUAGE sql AS $$
 SELECT apply_tier_billing(wid,revision,delivery,sub,customer,token,state,starts,ends,scheduled,tier)
 FROM workspaces WHERE id=wid
$$;
--> statement-breakpoint
-- Claim all work before dispatch so two tabs cannot queue competing batches.
CREATE FUNCTION begin_research(wid uuid,cid uuid,rid text,trial_budget int,paid_budget int)
RETURNS int LANGUAGE plpgsql AS $$
DECLARE c campaigns; w workspaces; q record; n int;
BEGIN
 SELECT * INTO STRICT w FROM workspaces WHERE id=wid FOR UPDATE;
 SELECT * INTO STRICT c FROM campaigns WHERE workspace_id=wid AND id=cid FOR UPDATE;
 IF c.status='researching' AND c.heartbeat>now()-interval '10 minutes' THEN RETURN 0; END IF;
 SELECT * INTO q FROM workspace_allowance(w,now());
 IF NOT q.available OR q.used>=q.capacity OR
 (CASE WHEN w.spend_period IS DISTINCT FROM w.period_start THEN 0 ELSE w.research_spend END)
 >= (CASE WHEN w.plan_status='trial' THEN trial_budget ELSE paid_budget END) THEN RETURN 0; END IF;
 UPDATE leads SET research_status='pending',research_run=rid,research_stage='queued'
 WHERE workspace_id=wid AND campaign_id=cid AND exclusion_status='kept'
 AND research_status IN ('pending','failed','researching') AND api_cost_cents<9
 AND NOT EXISTS (SELECT FROM drafts WHERE workspace_id=wid AND lead_id=leads.id);
 GET DIAGNOSTICS n = ROW_COUNT;
 UPDATE leads SET research_status='failed',research_stage='blocked' WHERE workspace_id=wid AND campaign_id=cid
 AND research_status IN ('pending','researching') AND api_cost_cents>=9;
 UPDATE campaigns SET status=CASE WHEN n>0 THEN 'researching'::campaign_status ELSE 'ready'::campaign_status END,
 dispatch_id=rid,heartbeat=now() WHERE id=cid AND workspace_id=wid AND (n>0 OR status='researching');
 RETURN n;
END $$;
--> statement-breakpoint
-- Reserve one cent for search. Free drafts still require a unique stage claim. Never replay an uncertain call.
CREATE OR REPLACE FUNCTION reserve_research(wid uuid,cid uuid,lid uuid,run_id text,stage text,trial_budget int,paid_budget int)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE w workspaces; q record; l leads; spent integer; budget integer; cost integer := CASE WHEN stage='search' THEN 1 ELSE 0 END;
BEGIN
 SELECT * INTO STRICT w FROM workspaces WHERE id=wid FOR UPDATE;
 SELECT * INTO l FROM leads WHERE workspace_id=wid AND campaign_id=cid AND id=lid AND exclusion_status='kept' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF stage='search' THEN
   IF l.research_status NOT IN ('pending','failed') OR (l.research_stage='queued' AND l.research_run IS DISTINCT FROM run_id) OR (l.research_run=run_id AND l.research_stage IS DISTINCT FROM 'queued') OR EXISTS (SELECT FROM campaigns WHERE workspace_id=wid AND id=cid AND dispatch_id IS NOT NULL AND dispatch_id<>run_id) THEN RETURN false; END IF;
 ELSIF stage='draft' THEN
   IF l.research_status<>'researching' OR l.research_run IS DISTINCT FROM run_id OR l.research_stage<>'search' THEN RETURN false; END IF;
 ELSE RETURN false;
 END IF;
 SELECT * INTO q FROM workspace_allowance(w,clock_timestamp());
 spent:=CASE WHEN w.spend_period IS DISTINCT FROM w.period_start THEN 0 ELSE w.research_spend END;
 budget:=CASE WHEN w.plan_status='trial' THEN trial_budget ELSE paid_budget END;
 IF NOT q.available OR q.used>=q.capacity OR l.api_cost_cents>=10 OR l.api_cost_cents+cost>=10 OR l.api_cost_cents+cost>20 OR spent+cost>budget THEN
   UPDATE leads SET research_status='failed',research_run=run_id,research_stage='blocked' WHERE id=lid AND workspace_id=wid;
   RETURN false;
 END IF;
 UPDATE workspaces SET spend_period=period_start,research_spend=spent+cost WHERE id=wid;
 UPDATE leads SET research_status='researching',research_run=run_id,research_stage=stage,api_cost_cents=api_cost_cents+cost
 WHERE id=lid AND workspace_id=wid;
 RETURN true;
END $$;

--> statement-breakpoint
CREATE FUNCTION approved_destination(l leads) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT l.review_status='approved' AND l.exclusion_status='kept' AND
 EXISTS(SELECT FROM drafts d WHERE d.workspace_id=l.workspace_id AND d.lead_id=l.id) AND
 NOT EXISTS(SELECT FROM exclusions e WHERE e.workspace_id=l.workspace_id AND
 ((e.type='email' AND e.value=lower(l.email)) OR (e.type='domain' AND e.value IN
 (regexp_replace(lower(split_part(l.email,'@',2)),'^www[.]',''),lower(l.website)))))
$$;
--> statement-breakpoint
CREATE FUNCTION review_changed_copy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (OLD.touch1,OLD.touch2,OLD.touch3,OLD.touch4) IS DISTINCT FROM (NEW.touch1,NEW.touch2,NEW.touch3,NEW.touch4) THEN
 UPDATE leads SET review_status='needs_review' WHERE workspace_id=NEW.workspace_id AND id=NEW.lead_id AND review_status='approved';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER review_changed_copy AFTER UPDATE ON drafts FOR EACH ROW EXECUTE FUNCTION review_changed_copy();
