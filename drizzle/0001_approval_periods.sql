CREATE TABLE "approval_usage" (
	"workspace_id" uuid NOT NULL,
	"lead_id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"period_start" timestamp with time zone,
	"approved_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "billing_events" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "period_start" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "period_end" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "billing_state" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "cancel_scheduled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "billing_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "checkout_token" uuid;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "checkout_url" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "reconcile_usage" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "approval_usage" ADD CONSTRAINT "approval_usage_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_usage" ADD CONSTRAINT "approval_usage_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_events" ADD CONSTRAINT "billing_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "usage_period_idx" ON "approval_usage" USING btree ("workspace_id","kind","period_start");--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_dodo_subscription_id_unique" UNIQUE("dodo_subscription_id");--> statement-breakpoint
UPDATE workspaces SET reconcile_usage = true
WHERE plan_status <> 'trial' AND EXISTS (
 SELECT 1 FROM leads WHERE workspace_id=workspaces.id AND (review_status='approved' OR pushed_to_smartlead_at IS NOT NULL)
);
--> statement-breakpoint
INSERT INTO approval_usage(workspace_id,lead_id,kind,approved_at)
SELECT w.id,l.id,CASE WHEN w.plan_status='trial' THEN 'trial' ELSE 'legacy' END,NULL
FROM leads l JOIN workspaces w ON w.id=l.workspace_id
WHERE l.review_status='approved' OR l.pushed_to_smartlead_at IS NOT NULL;
--> statement-breakpoint
CREATE FUNCTION workspace_allowance(w workspaces, at_time timestamptz)
RETURNS TABLE(used int, capacity int, available boolean)
LANGUAGE sql STABLE AS $$
 SELECT count(*)::int, CASE WHEN w.plan_status='trial' THEN 50 ELSE 1000 END,
 NOT w.reconcile_usage AND (w.plan_status='trial' OR
   (w.plan_status='active' AND w.period_start IS NOT NULL AND w.period_end IS NOT NULL
    AND w.period_start <= at_time AND at_time < w.period_end))
 FROM approval_usage u WHERE u.workspace_id=w.id AND
 ((w.plan_status='trial' AND u.kind='trial') OR
  (w.plan_status<>'trial' AND u.kind='paid' AND u.period_start=w.period_start))
$$;
--> statement-breakpoint
-- VOLATILE statements see commits made while waiting for the workspace lock.
CREATE FUNCTION approve_leads(wid uuid, cid uuid, ids uuid[]) RETURNS text
LANGUAGE plpgsql VOLATILE AS $$
DECLARE w workspaces; q record; needed int; remaining int; approved_time timestamptz;
BEGIN
 SELECT * INTO STRICT w FROM workspaces WHERE id=wid FOR UPDATE;
 PERFORM 1 FROM leads l JOIN drafts d ON d.lead_id=l.id AND d.workspace_id=wid
 WHERE l.workspace_id=wid AND l.campaign_id=cid AND l.id=ANY(ids)
 AND l.exclusion_status='kept' AND l.research_status IN ('ready_for_review','no_source')
 ORDER BY l.id FOR UPDATE OF l;
 IF NOT FOUND OR (SELECT count(*) FROM leads l JOIN drafts d ON d.lead_id=l.id AND d.workspace_id=wid
 WHERE l.workspace_id=wid AND l.campaign_id=cid AND l.id=ANY(ids)
 AND l.exclusion_status='kept' AND l.research_status IN ('ready_for_review','no_source')) <> cardinality(ids)
 THEN RETURN 'Selection changed. Refresh the review queue.'; END IF;
 approved_time := clock_timestamp();
 SELECT * INTO q FROM workspace_allowance(w,approved_time);
 SELECT count(*) INTO needed FROM unnest(ids) x WHERE NOT EXISTS
 (SELECT 1 FROM approval_usage WHERE workspace_id=wid AND lead_id=x);
 IF needed>0 AND NOT q.available THEN RETURN 'New approvals unavailable. Check Settings → Billing.'; END IF;
 remaining := greatest(0,q.capacity-q.used);
 IF needed>remaining THEN RETURN format('You have %s approvals remaining. Select %s or fewer new drafts to continue.',remaining,remaining); END IF;
 INSERT INTO approval_usage(workspace_id,lead_id,kind,period_start,approved_at)
 SELECT wid,x,CASE WHEN w.plan_status='trial' THEN 'trial' ELSE 'paid' END,w.period_start,approved_time
 FROM unnest(ids) x ON CONFLICT (lead_id) DO NOTHING;
 UPDATE leads SET review_status='approved',rejection_reason=NULL,updated_at=approved_time AT TIME ZONE 'UTC'
 WHERE workspace_id=wid AND campaign_id=cid AND id=ANY(ids);
 RETURN NULL;
END $$;


--> statement-breakpoint
CREATE FUNCTION apply_billing(wid uuid, revision int, delivery text, sub text, customer text,
 token text, state text, starts timestamptz, ends timestamptz, scheduled boolean)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE w workspaces; plan plan_status;
BEGIN
 SELECT * INTO STRICT w FROM workspaces WHERE id=wid FOR UPDATE;
 IF EXISTS(SELECT FROM billing_events WHERE id=delivery AND workspace_id=wid) THEN RETURN true; END IF;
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
 UPDATE workspaces SET plan_status=plan, monthly_quota=1000, billing_state=state,
 period_start=CASE WHEN starts IS NULL OR starts<w.period_end THEN w.period_start ELSE starts END,
 period_end=coalesce(ends,w.period_end), cancel_scheduled=scheduled,
 billing_revision=revision+1, dodo_subscription_id=sub, dodo_customer_id=customer,
 checkout_token=CASE WHEN w.dodo_subscription_id=sub THEN checkout_token END,
 checkout_url=CASE WHEN w.dodo_subscription_id=sub THEN checkout_url END,
 updated_at=now() AT TIME ZONE 'UTC' WHERE id=wid;
 INSERT INTO billing_events(id,workspace_id) VALUES(delivery,wid);
 RETURN true;
END $$;
