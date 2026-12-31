import assert from "node:assert/strict";
import test from "node:test";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config } from "../proxy";

test("production Clerk assets reach the proxy while static JS bypasses it", () => {
  const matches = (url: string) =>
    unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });
  for (const url of [
    "/__clerk/npm/@clerk/clerk-js@6/dist/clerk.browser.js",
    "/__clerk/npm/@clerk/ui@1/dist/ui.browser.js",
    "/__clerk/v1/environment",
    "/__clerk/v1/oauth_callback",
    "/dashboard",
  ]) {
    assert.equal(matches(url), true, url);
  }
  assert.equal(matches("/_next/static/chunks/app.js"), false);
  assert.equal(matches("/example.js"), false);
});
