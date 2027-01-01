import {
  access,
  binding,
  claimWrite,
  finishWrite,
  operationData,
} from "@/db/queries/mailbox";
import { config, digest, draftRequest, postDraft } from "./mailbox";
import { decryptSecret } from "./crypto";
import { providerSchema } from "./validators/mailbox";

export async function saveOperation(
  workspaceId: string,
  id: string,
  admin: (org: string, user: string) => Promise<boolean>,
) {
  const data = await operationData(workspaceId, id);
  if (!data) return;
  const { box, op, org } = data;
  const provider = providerSchema.parse(op.provider);
  if (!box || !config(provider) || !(await admin(org, op.userId)))
    return finishWrite(workspaceId, id, "queued", "failed");
  const token = await access(box, provider).catch(() => false as const);
  if (token === null) throw Error("Concurrent refresh");
  if (!token) return finishWrite(workspaceId, id, "queued", "revoked");
  const current = await claimWrite(workspaceId, id, box.id);
  if (!current) return finishWrite(workspaceId, id, "queued", "failed");
  let request;
  try {
    if (digest(JSON.stringify([current.email, current.body])) !== op.version)
      throw Error("Changed");
    request = draftRequest(provider, {
      to: current.email,
      body: current.body,
      subject: decryptSecret(op.subject, binding(op) + op.version),
    });
  } catch {
    return finishWrite(workspaceId, id, "writing", "failed");
  }
  const result = await postDraft(request, token);
  await finishWrite(workspaceId, id, "writing", result.status, result.id);
}
