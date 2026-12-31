import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export interface WorkspaceContext {
  userId: string;
  orgId: string;
  admin: boolean;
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
  adminOnly?: boolean;
  redirectOnMissing?: boolean;
}): Promise<WorkspaceContext> {
  return workspaceContext(await auth(), options);
}
export function workspaceContext(
  {
    userId,
    orgId,
    orgRole,
  }: { userId: string | null; orgId?: string | null; orgRole?: string | null },
  options?: { redirectOnMissing?: boolean; adminOnly?: boolean },
): WorkspaceContext {
  const shouldRedirect = options?.redirectOnMissing ?? true;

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
      403,
    );
  }

  const admin = orgRole === "org:admin";
  if (options?.adminOnly && !admin)
    throw new WorkspaceAuthError(
      "Ask a workspace administrator to manage this setting.",
      403,
    );
  return { userId, orgId, admin };
}
