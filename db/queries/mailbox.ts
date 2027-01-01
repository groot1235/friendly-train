import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { mailboxes, mailboxStates, mailboxWrites } from "@/db/schema";
import {
  digest,
  unpack,
  random,
  refresh,
  type Credentials,
} from "@/lib/mailbox";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import type { Provider } from "@/lib/validators/mailbox";

export type Owner = { workspaceId: string; userId: string; provider: Provider };
type Box = typeof mailboxes.$inferSelect;
export const binding = (o: {
  workspaceId: string;
  userId: string;
  provider: string;
}) => JSON.stringify([o.workspaceId, o.userId, o.provider]);
const owner = (o: Owner, t: typeof mailboxes | typeof mailboxStates) =>
  and(
    eq(t.workspaceId, o.workspaceId),
    eq(t.userId, o.userId),
    eq(t.provider, o.provider),
  );
export async function startConsent(o: Owner) {
  await db
    .delete(mailboxStates)
    .where(and(owner(o, mailboxStates), sql`expires<=now()`));
  const state = random(),
    verifier = random();
  await db.insert(mailboxStates).values({
    ...o,
    state: digest(state),
    verifier: encryptSecret(verifier, binding(o)),
    expires: new Date(Date.now() + 600000),
  });
  return { state, verifier };
}
export async function consume(o: Owner, state: string) {
  const [row] = await db
    .delete(mailboxStates)
    .where(
      and(
        owner(o, mailboxStates),
        eq(mailboxStates.state, digest(state)),
        sql`expires>now()`,
      ),
    )
    .returning();
  if (!row) throw Error("Invalid state");
  return decryptSecret(row.verifier, binding(o));
}
export async function connect(o: Owner, identity: string, c: Credentials) {
  const encrypted = encryptSecret(JSON.stringify(c), binding(o) + identity);
  const { rows } =
    await db.execute(sql`insert into mailboxes(workspace_id,user_id,provider,identity,credentials) values(${o.workspaceId},${o.userId},${o.provider},${identity},${encrypted})
 on conflict(workspace_id,user_id,provider) do update set credentials=excluded.credentials,refresh_until=null,id=gen_random_uuid()
 where mailboxes.identity=excluded.identity returning id`);
  if (!rows.length) throw Error("Disconnect old account first");
}
export async function disconnect(o: Owner) {
  await db.delete(mailboxStates).where(owner(o, mailboxStates));
  await db.delete(mailboxes).where(owner(o, mailboxes));
}
export async function boxes(workspaceId: string, userId: string) {
  return db
    .select()
    .from(mailboxes)
    .where(
      and(eq(mailboxes.workspaceId, workspaceId), eq(mailboxes.userId, userId)),
    );
}
export async function access(box: Box, provider: Provider) {
  const ctx = binding(box) + box.identity;
  const old = unpack(box.credentials, ctx);
  if (old.expires > Date.now() + 60000) return old.access;
  const match = and(
    eq(mailboxes.workspaceId, box.workspaceId),
    eq(mailboxes.id, box.id),
    eq(mailboxes.credentials, box.credentials),
  );
  const [locked] = await db
    .update(mailboxes)
    .set({ refreshUntil: sql`now()+interval '30 seconds'` })
    .where(and(match, sql`(refresh_until is null or refresh_until<now())`))
    .returning({ id: mailboxes.id });
  if (!locked) return null;
  const next = await refresh(provider, old);
  const [saved] = await db
    .update(mailboxes)
    .set({
      credentials: encryptSecret(JSON.stringify(next), ctx),
      refreshUntil: null,
    })
    .where(match)
    .returning({ id: mailboxes.id });
  return saved ? next.access : null;
}
export async function preview(
  workspaceId: string,
  campaignId: string,
  touch: number,
  userId: string,
  mailbox: string | null,
) {
  const { rows } =
    await db.execute(sql`select l.id,l.email,d.claim,d.source_url as url,
 (array[d.touch1,d.touch2,d.touch3,d.touch4])[${touch}::int] as body,
 m.version as previous, case when m.status='writing' and m.changed<now()-interval '1 minute' then 'unconfirmed' else m.status end as status
 from leads l join drafts d on d.workspace_id=l.workspace_id and d.lead_id=l.id
 left join lateral (select status,changed,version from mailbox_writes where workspace_id=l.workspace_id and user_id=${userId} and lead_id=l.id and touch=${touch} and identity=(select identity from mailboxes where workspace_id=l.workspace_id and user_id=${userId} and id=${mailbox}) order by changed desc limit 1)m on true
 where l.workspace_id=${workspaceId} and l.campaign_id=${campaignId} and approved_destination(l) order by l.id`);
  return rows.map((r) => {
    const row = r as {
      id: string;
      email: string;
      body: string;
      claim: string | null;
      url: string | null;
      status: string | null;
    };
    const version = digest(JSON.stringify([row.email, row.body]));
    return {
      id: row.id,
      email: row.email,
      body: row.body,
      claim: row.claim,
      url: row.url,
      status: r.previous === version ? row.status : null,
      version,
    };
  });
}
export async function reserveWrite(
  box: Box,
  leadId: string,
  touch: number,
  version: string,
  subject: string,
) {
  const encrypted = encryptSecret(subject, binding(box) + version);
  const { rows } =
    await db.execute(sql`insert into mailbox_writes(workspace_id,user_id,provider,mailbox,identity,lead_id,touch,version,subject)
 select b.workspace_id,b.user_id,b.provider,b.id,b.identity,l.id,${touch},${version},${encrypted} from mailboxes b join leads l on l.workspace_id=b.workspace_id
 where b.workspace_id=${box.workspaceId} and b.id=${box.id} and b.user_id=${box.userId} and l.id=${leadId} and approved_destination(l) and exists(select from workspaces w cross join lateral workspace_allowance(w,now()) q where w.id=b.workspace_id and q.available)
 on conflict(workspace_id,provider,identity,lead_id,touch,version) do update set id=gen_random_uuid(),status='queued',mailbox=excluded.mailbox,subject=excluded.subject,changed=now()
 where mailbox_writes.user_id=excluded.user_id and (mailbox_writes.status in ('failed','revoked') or (mailbox_writes.status='limited' and mailbox_writes.changed<now()-interval '1 minute') or (mailbox_writes.status='queued' and mailbox_writes.changed<now()-interval '2 minutes'))
 returning id`);
  return rows[0]?.id as string | undefined;
}
export async function operationData(workspaceId: string, id: string) {
  const [op] = await db
    .select()
    .from(mailboxWrites)
    .where(
      and(
        eq(mailboxWrites.workspaceId, workspaceId),
        eq(mailboxWrites.id, id),
        eq(mailboxWrites.status, "queued"),
      ),
    );
  if (!op) return;
  const box = (await boxes(workspaceId, op.userId)).find(
    (b) => b.id === op.mailbox && b.identity === op.identity,
  );
  const { rows } = await db.execute(
    sql`select clerk_org_id from workspaces where id=${workspaceId}`,
  );
  return { op, box, org: rows[0].clerk_org_id as string };
}
export async function claimWrite(
  workspaceId: string,
  id: string,
  mailbox: string,
) {
  const { rows } =
    await db.execute(sql`update mailbox_writes m set status='writing',changed=now()
 from leads l join drafts d on d.lead_id=l.id and d.workspace_id=l.workspace_id
 join workspaces w on w.id=l.workspace_id cross join lateral workspace_allowance(w,now()) q, mailboxes b
 where m.id=${id} and m.workspace_id=${workspaceId} and m.status='queued' and l.workspace_id=m.workspace_id and l.id=m.lead_id
 and approved_destination(l) and q.available and b.id=${mailbox} and b.id=m.mailbox and b.identity=m.identity and b.workspace_id=m.workspace_id and b.user_id=m.user_id
 returning l.email,(array[d.touch1,d.touch2,d.touch3,d.touch4])[m.touch] as body`);
  return rows[0] as { email: string; body: string } | undefined;
}
export async function finishWrite(
  workspaceId: string,
  id: string,
  expected: "queued" | "writing",
  status: string,
  remoteId?: string,
) {
  await db
    .update(mailboxWrites)
    .set({ status, remoteId, changed: new Date() })
    .where(
      and(
        eq(mailboxWrites.workspaceId, workspaceId),
        eq(mailboxWrites.id, id),
        eq(mailboxWrites.status, expected),
      ),
    );
}
