import { schemaTask } from "@trigger.dev/sdk";
import { writeTaskSchema } from "@/lib/validators/mailbox";
import { saveOperation } from "@/lib/mailbox-worker";
import { finishWrite } from "@/db/queries/mailbox";

export const saveMailboxDraft = schemaTask({
  id: "save-mailbox-draft",
  schema: writeTaskSchema,
  queue: { concurrencyLimit: 3 },
  retry: { maxAttempts: 3, minTimeoutInMs: 3000, factor: 2 },
  onFailure: async ({ payload: p }) => {
    await finishWrite(p.workspaceId, p.operation, "queued", "failed");
  },
  run: async ({ workspaceId, operation }) => {
    try {
      await saveOperation(workspaceId, operation, async (org, user) => {
        const key = process.env.CLERK_SECRET_KEY;
        if (!key) return false;
        const url = new URL(
          "https://api.clerk.com/v1/organizations/" +
            encodeURIComponent(org) +
            "/memberships",
        );
        url.searchParams.set("user_id", user);
        const response = await fetch(url, {
          headers: { Authorization: "Bearer " + key },
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw Error("Membership unavailable");
        const list = await response.json();
        return list.data.some(
          (m: { role: string; public_user_data?: { user_id: string } }) =>
            m.role === "org:admin" && m.public_user_data?.user_id === user,
        );
      });
    } catch {
      throw Error("Draft operation unavailable");
    }
  },
});
