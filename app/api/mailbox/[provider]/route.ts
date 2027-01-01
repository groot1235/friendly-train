import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import {
  consume,
  connect,
  disconnect,
  startConsent,
} from "@/db/queries/mailbox";
import { providerSchema, callbackSchema } from "@/lib/validators/mailbox";
import { authorize, consent } from "@/lib/mailbox";
type Context = { params: Promise<{ provider: string }> };
async function handle(req: Request, ctx: Context) {
  const origin = process.env.NEXT_PUBLIC_APP_URL;
  if (
    !origin ||
    new URL(req.url).origin !== origin ||
    (req.method === "POST" && req.headers.get("origin") !== origin)
  )
    return new Response(null, { status: 403 });
  const back = (result: string) =>
    NextResponse.redirect(origin + "/settings/integrations?mailbox=" + result, {
      status: 303,
      headers: {
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-store",
      },
    });
  try {
    const { userId, orgId } = await requireWorkspaceContext({
      adminOnly: true,
      redirectOnMissing: false,
    });
    const provider = providerSchema.parse((await ctx.params).provider);
    const { id: workspaceId } = await getOrCreateWorkspaceByClerkOrgId(orgId);
    const o = { userId, workspaceId, provider };
    if (req.method === "POST") {
      const action = (await req.formData()).get("action");
      if (action === "connect") {
        const { state, verifier } = await startConsent(o);
        return NextResponse.redirect(consent(provider, state, verifier), 303);
      }
      if (action !== "disconnect") return back("failed");
      await disconnect(o);
    } else {
      const query = new URL(req.url).searchParams;
      const state = query.get("state") ?? "";
      const verifier = await consume(o, state);
      if (query.has("error")) return back("denied");
      const { code } = callbackSchema.parse({ state, code: query.get("code") });
      const data = await authorize(provider, state, code, verifier);
      await connect(o, data.identity, data.credentials);
    }
    revalidatePath("/settings/integrations");
    return back("updated");
  } catch (e) {
    if (e instanceof WorkspaceAuthError)
      return new Response(null, { status: e.status });
    return back("failed");
  }
}
export const POST = handle;
export const GET = handle;
