-- Reserve one cent for search. Free drafts still require a unique stage claim. Never replay an uncertain call.
CREATE OR REPLACE FUNCTION reserve_research(wid uuid,cid uuid,lid uuid,run_id text,stage text,trial_budget int,paid_budget int)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE w workspaces; q record; l leads; spent integer; budget integer; cost integer := CASE WHEN stage='search' THEN 1 ELSE 0 END;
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
 IF NOT q.available OR q.used>=q.capacity OR l.api_cost_cents>=10 OR l.api_cost_cents+cost>20 OR spent+cost>budget THEN
   UPDATE leads SET research_status='failed',research_run=run_id,research_stage='blocked' WHERE id=lid AND workspace_id=wid;
   RETURN false;
 END IF;
 UPDATE workspaces SET spend_period=period_start,research_spend=spent+cost WHERE id=wid;
 UPDATE leads SET research_status='researching',research_run=run_id,research_stage=stage,api_cost_cents=api_cost_cents+cost
 WHERE id=lid AND workspace_id=wid;
 RETURN true;
END $$;
