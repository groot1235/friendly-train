import { workspaceRead } from "@/db/queries/workspaces";
import { Suspense } from "react";
import { requireWorkspaceContext } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceSmartleadKeyStatus,
} from "@/db/queries/workspaces";
import { boxes, binding } from "@/db/queries/mailbox";
import { config, unpack } from "@/lib/mailbox";
import { MailboxSettings } from "@/components/integrations/smartlead-settings";

async function IntegrationsContent({
  query,
}: {
  query: Promise<{ mailbox?: string }>;
}) {
  const result = (await query).mailbox;
  const { orgId, admin, userId } = await requireWorkspaceContext();
  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
  const { connected } = await workspaceRead(
    getWorkspaceSmartleadKeyStatus(workspace.id),
  );

  const accounts = await boxes(workspace.id, userId);
  return (
    <>
      {result && (
        <p role="status">
          {result === "updated"
            ? "Connection updated."
            : result === "denied"
              ? "Consent declined."
              : "Could not authorize mailbox. Reconnect with the same account or disconnect first."}
        </p>
      )}
      <MailboxSettings
        connected={connected}
        admin={admin}
        accounts={(["gmail", "outlook"] as const).map((provider) => {
          const account = accounts.find((b) => b.provider === provider);
          let email = "";
          if (account)
            try {
              email = unpack(
                account.credentials,
                binding(account) + account.identity,
              ).email;
            } catch {
              email = "Credentials unavailable";
            }
          const enabled =
            !!config(provider) && !!process.env.TRIGGER_SECRET_KEY;
          return { provider, account: !!account, email, enabled };
        })}
      />
    </>
  );
}

export default function IntegrationsSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ mailbox?: string }>;
}) {
  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <h1 className="text-base font-semibold tracking-tight text-neutral-900">
          Integrations
        </h1>
      </header>
      <div className="mx-auto space-y-4 max-w-3xl pt-2 sm:pt-5">
        <p className="text-[13px] text-neutral-600">
          Saving drafts requires separate permission, even if you sign in with
          Google.
        </p>
        <Suspense
          fallback={
            <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
          }
        >
          <IntegrationsContent query={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
