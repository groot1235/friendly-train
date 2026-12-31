ALTER TABLE "leads" ADD COLUMN "research_run" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "research_stage" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "push_token" uuid;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "push_destination" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "research_spend" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "spend_period" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "kept_campaign_email_idx" ON "leads" USING btree ("campaign_id","email") WHERE exclusion_status = 'kept';--> statement-breakpoint
CREATE INDEX "contacted_idx" ON "leads" USING btree ("workspace_id","email") WHERE pushed_to_smartlead_at is not null;
--> statement-breakpoint
DROP INDEX "leads_campaign_email_unique_idx";
--> statement-breakpoint
-- Pre-authorize one cent per provider call. Never replay an uncertain call.
CREATE FUNCTION reserve_research(wid uuid,cid uuid,lid uuid,run_id text,stage text,trial_budget int,paid_budget int)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE w workspaces; q record; l leads; spent integer; budget integer;
BEGIN
 SELECT * INTO STRICT w FROM workspaces WHERE id=wid FOR UPDATE;
 SELECT * INTO l FROM leads WHERE workspace_id=wid AND campaign_id=cid AND id=lid AND exclusion_status='kept' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF stage='search' THEN
   IF l.research_status NOT IN ('pending','failed') OR l.research_run=run_id THEN RETURN false; END IF;
 ELSIF stage='draft' THEN
   IF l.research_status<>'researching' OR l.research_run IS DISTINCT FROM run_id OR l.research_stage<>'search' THEN RETURN false; END IF;
 ELSE RETURN false;
 END IF;
 SELECT * INTO q FROM workspace_allowance(w,clock_timestamp());
 spent:=CASE WHEN w.spend_period IS DISTINCT FROM w.period_start THEN 0 ELSE w.research_spend END;
 budget:=CASE WHEN w.plan_status='trial' THEN trial_budget ELSE paid_budget END;
 IF NOT q.available OR q.used>=q.capacity OR l.api_cost_cents>=10 OR l.api_cost_cents+1>20 OR spent+1>budget THEN
   UPDATE leads SET research_status='failed',research_run=run_id,research_stage='blocked' WHERE id=lid AND workspace_id=wid;
   RETURN false;
 END IF;
 UPDATE workspaces SET spend_period=period_start,research_spend=spent+1 WHERE id=wid;
 UPDATE leads SET research_status='researching',research_run=run_id,research_stage=stage,api_cost_cents=api_cost_cents+1
 WHERE id=lid AND workspace_id=wid;
 RETURN true;
END $$;
--> statement-breakpoint
CREATE FUNCTION pushable(l leads) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT l.exclusion_status='kept' AND l.review_status='approved' AND l.pushed_to_smartlead_at IS NULL
 AND l.push_token IS NULL AND EXISTS(SELECT FROM drafts d WHERE d.workspace_id=l.workspace_id AND d.lead_id=l.id)
 AND NOT EXISTS(SELECT FROM exclusions e WHERE e.workspace_id=l.workspace_id AND
 ((e.type='email' AND e.value=lower(l.email)) OR (e.type='domain' AND e.value IN
 (regexp_replace(lower(split_part(l.email,'@',2)),'^www[.]',''),lower(l.website)))))
 AND NOT EXISTS(SELECT FROM leads prev WHERE prev.workspace_id=l.workspace_id AND prev.email=l.email
 AND (prev.pushed_to_smartlead_at IS NOT NULL OR prev.push_token IS NOT NULL))
$$;
--> statement-breakpoint
CREATE FUNCTION claim_push(wid uuid,cid uuid,lid uuid,token uuid,dest text) RETURNS SETOF leads LANGUAGE plpgsql AS $$
BEGIN
 PERFORM FROM workspaces WHERE id=wid FOR UPDATE;
 RETURN QUERY UPDATE leads l SET push_token=token,push_destination=dest
 WHERE l.workspace_id=wid AND l.campaign_id=cid AND l.id=lid AND pushable(l) RETURNING l.*;
END $$;
