import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { NextResponse } from "next/server";
import * as validators from "@/lib/validators/mailbox";
import { WorkspaceAuthError } from "@/lib/auth";

test("mailbox routes enforce origin and admin, consume denial and fail closed on replay", async () => {
  const origin = "https://app.example.org";
  const url = origin + "/api/mailbox/gmail";
  const state = "A".repeat(43);
  let admin = false,
    consumed = false,
    authorizations = 0,
    connections = 0;
  const modules: Record<string, unknown> = {
    "next/server": { NextResponse },
    "next/cache": { revalidatePath: () => {} },
    "@/lib/auth": {
      WorkspaceAuthError,
      requireWorkspaceContext: (options: {
        adminOnly: boolean;
        redirectOnMissing: boolean;
      }) => {
        assert.equal(options.adminOnly, true);
        assert.equal(options.redirectOnMissing, false);
        if (!admin) throw new WorkspaceAuthError("Forbidden", 403);
        return { userId: "user", orgId: "org" };
      },
    },
    "@/lib/validators/mailbox": validators,
    "@/db/queries/workspaces": {
      getOrCreateWorkspaceByClerkOrgId: () => ({ id: "wid" }),
    },
    "@/db/queries/mailbox": {
      consume: (
        o: { userId: string; workspaceId: string; provider: string },
        key: string,
      ) => {
        assert.equal(o.userId, "user");
        assert.equal(o.workspaceId, "wid");
        assert.equal(o.provider, "gmail");
        if (consumed || key !== state) throw Error("Invalid state");
        consumed = true;
        return "verifier";
      },
      connect: () => {
        connections++;
      },
    },
    "@/lib/mailbox": {
      authorize: () => {
        authorizations++;
        return { identity: "identity", credentials: {} };
      },
    },
  };
  type Handler = (
    req: Request,
    ctx: { params: Promise<{ provider: string }> },
  ) => Promise<Response>;
  const fixture = { exports: {} as Record<string, Handler> };
  runInNewContext(
    transformSync(readFileSync("app/api/mailbox/[provider]/route.ts", "utf8"), {
      loader: "ts",
      format: "cjs",
    }).code,
    {
      module: fixture,
      process: { env: { NEXT_PUBLIC_APP_URL: origin } },
      URL,
      Response,
      require: (name: string) => modules[name],
    },
  );
  const ctx = { params: Promise.resolve({ provider: "gmail" }) };
  const get = (params: string) =>
    fixture.exports.GET(
      new Request(url + "?state=" + state + "&" + params),
      ctx,
    );
  assert.equal((await get("code=fixture")).status, 403);
  admin = true;
  assert.equal(
    (
      await fixture.exports.POST(
        new Request(url, {
          method: "POST",
          headers: { Origin: "https://other.example" },
        }),
        ctx,
      )
    ).status,
    403,
  );
  const denied = await get("error=access_denied&code=fixture");
  assert.equal(
    denied.headers.get("location"),
    origin + "/settings/integrations?mailbox=denied",
  );
  assert.ok(consumed);
  assert.equal(
    (await get("code=fixture")).headers.get("location"),
    origin + "/settings/integrations?mailbox=failed",
  );
  assert.equal(authorizations, 0);
  assert.equal(connections, 0);
  consumed = false;
  assert.equal(
    (await get("code=fixture&returnTo=https://other.example")).headers.get(
      "location",
    ),
    origin + "/settings/integrations?mailbox=updated",
  );
  assert.equal(authorizations, 1);
  assert.equal(connections, 1);
});
