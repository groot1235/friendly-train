-- Read only. Snapshot for Unscrib migrations 0000 through 0004.
-- Run on the same Neon branch and database used by Vercel Production.
-- If drizzle.__drizzle_migrations is missing, investigate the baseline before migrating.
WITH expected_migrations(label,stamp,lf,crlf) AS (VALUES
('0000_loving_luminals',1798563461201,'3d59110dd20117c9201e95f7595ad7cf7100ba54624b57208c5aad9aecc64038','445b9b1cad5a0468406efe49fb7872964707b4c3c30c08279d9ac0210a4517b8'),
('0001_approval_periods',1798698634424,'47c4c3f2c719103bf8dcda50e536584dd9ee0a0bbfcc226461a4e7dbb0487dd0','cbf70c7f085937824df5f70890b7d42d5de4244525c3275473a1b71a805d83c1'),
('0002_delivery_and_spend',1798698892418,'7b1d049fefff481c88d3a254dc7675ea7e9049e103235d0a7801137a51ba738b','1ee00a76a2e9503cbd9ee22d044fa89c9a4f4ee89ce9ab48f26725f8fb11254b'),
('0003_push_lookup',1798699054577,'9adcee15cea2379c679bb9029fdfe6dd39d5e1c8ccbf14de71514c2c783f1474','9adcee15cea2379c679bb9029fdfe6dd39d5e1c8ccbf14de71514c2c783f1474'),
('0004_free_openrouter_drafts',1798725147542,'ceaabe68c8117126d3fb218f2daebf4c083e157cc28a29aea977ead7853c6e97','44a579122145f16ed6c7bc4d89a03fcf1f69364efc15c8e4048e2b17a56182f6')
), expected_functions(signature,body_hash) AS (VALUES
('public.workspace_allowance(public.workspaces,timestamptz)','90369280edfffb5e06c05c33b5ee0a2f'),
('public.approve_leads(uuid,uuid,uuid[])','e0adc9633208745b9384dd0a7b11e171'),
('public.apply_billing(uuid,int,text,text,text,text,text,timestamptz,timestamptz,boolean)','4eadde1f3aeea071af06f3f7237b1c15'),
('public.reserve_research(uuid,uuid,uuid,text,text,int,int)','1c8ba489e5afe0853a11c35e3b35b521'),
('public.pushable(public.leads)','6343a68d92ca65cf69d51977f199f502'),
('public.claim_push(uuid,uuid,uuid,uuid,text)','b0353fc7617c5f20fb31bc7a730e3cf1')
), checks AS (
 SELECT label AS item, CASE WHEN count(*) FILTER (WHERE m.hash IN (lf,crlf))=1 AND count(m.id)=1 THEN 'OK'
 WHEN count(m.id)=0 THEN 'Missing' ELSE 'Check migration history' END AS result
 FROM expected_migrations e LEFT JOIN drizzle.__drizzle_migrations m ON m.created_at=e.stamp GROUP BY label
 UNION ALL
 SELECT signature, CASE WHEN p.oid IS NULL THEN 'Missing'
 WHEN md5(replace(p.prosrc,chr(13),''))=body_hash THEN 'OK' ELSE 'Function differs' END
 FROM expected_functions e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(signature)
 UNION ALL
 SELECT name, CASE WHEN to_regclass(name) IS NULL THEN 'Missing' ELSE 'OK' END
 FROM (VALUES ('public.approval_usage'),('public.billing_events'),('public.usage_period_idx'),('public.contacted_idx'),('public.push_lookup_idx')) AS objects(name)
 UNION ALL
 SELECT 'Unexpected migration entries', count(*)::text FROM drizzle.__drizzle_migrations
 WHERE created_at IS NULL OR created_at NOT IN (SELECT stamp FROM expected_migrations)
)
SELECT * FROM checks ORDER BY item;
