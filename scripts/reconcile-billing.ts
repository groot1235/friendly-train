import { readFileSync } from "node:fs";
import {
  billingWorkspaceId,
  reconciliationInput,
} from "../lib/validators/billing";
import { refreshBilling } from "../lib/billing-sync";
import { resolveLegacyUsage } from "../db/queries/billing";

async function main() {
  const workspaceId = billingWorkspaceId.parse(process.argv[2]);
  const file = process.argv[3];
  const reviewed = file
    ? reconciliationInput.parse(JSON.parse(readFileSync(file, "utf8")))
    : null;
  if (reviewed && reviewed.workspaceId !== workspaceId) throw new Error();
  await refreshBilling(workspaceId);
  if (reviewed)
    await resolveLegacyUsage(
      workspaceId,
      reviewed.expectedPeriodStart,
      reviewed.currentLeadIds,
    );
  console.log(
    "Provider state synchronized. Verify the billing panel and any remaining usage hold.",
  );
}
main().catch(() => {
  console.error(
    "Reconciliation failed. Verify provider state, workspace, period and reviewed lead IDs before retrying.",
  );
  process.exitCode = 1;
});
