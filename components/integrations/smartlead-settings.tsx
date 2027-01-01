import { disconnectSmartleadKeyAction } from "@/app/(app)/settings/integrations/actions";
export function MailboxSettings({
  admin,
  connected,
  accounts,
}: {
  admin: boolean;
  connected: boolean;
  accounts: {
    provider: string;
    email: string;
    enabled: boolean;
    account: boolean;
  }[];
}) {
  return (
    <>
      {accounts.map(({ provider, account, email, enabled }) => {
        return (
          <form
            key={provider}
            method="post"
            action={"/api/mailbox/" + provider}
            className="space-y-2 rounded-xl border bg-card p-4 text-sm"
          >
            <h2 className="font-semibold">
              {provider === "gmail" ? "Gmail" : "Outlook"} ·{" "}
              {email || "Not connected"}
            </h2>
            <p>
              {provider === "gmail"
                ? "Google Compose permission also allows sending."
                : "Microsoft Mail.ReadWrite permits reading and editing mail. We do not request Mail.Send."}{" "}
              Unscrib only saves approved drafts to your personal mailbox.
              Offline access lets confirmed batches finish after you leave.
            </p>
            {!admin ? (
              "Workspace admin required."
            ) : !enabled ? (
              "Provider setup or approval required."
            ) : (
              <button className="underline" name="action" value="connect">
                {account ? "Reconnect" : "Connect mailbox"}
              </button>
            )}
            {account && admin && (
              <button
                className="ml-3 underline"
                name="action"
                value="disconnect"
              >
                Disconnect
              </button>
            )}
          </form>
        );
      })}
      <section className="rounded-xl border p-4 text-sm">
        <h2>Smartlead · {connected ? "Legacy key saved" : "Not connected"}</h2>
        {connected && admin && (
          <form
            action={async () => {
              "use server";
              await disconnectSmartleadKeyAction();
            }}
          >
            <button className="underline">Disconnect Smartlead</button>
          </form>
        )}
        <h2>Instantly · Not connected</h2>
        <p>
          Direct connections are disabled. Neither campaign enrollment path
          guarantees that sending stays off. Use approved CSV for manual import
          into an inactive destination. Platform fees may apply.
        </p>
      </section>
    </>
  );
}
