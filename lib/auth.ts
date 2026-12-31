import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export interface WorkspaceContext {
  userId: string;
  orgId: string;
}

export class WorkspaceAuthError extends Error {
  status: 401 | 403;

  constructor(message: string, status: 401 | 403) {
    super(message);
    this.name = "WorkspaceAuthError";
    this.status = status;
  }
}

export async function requireWorkspaceContext(options?: {
  redirectOnMissing?: boolean;
}): Promise<WorkspaceContext> {
  const shouldRedirect = options?.redirectOnMissing ?? true;
  const { userId, orgId } = await auth();

  if (!userId) {
    if (shouldRedirect) {
      redirect("/sign-in");
    }
    throw new WorkspaceAuthError("Unauthorized: sign in required.", 401);
  }

  if (!orgId) {
    if (shouldRedirect) {
      redirect("/select-org");
    }
    throw new WorkspaceAuthError(
      "Forbidden: active organization workspace required.",
      403
    );
  }

  return { userId, orgId };
}
