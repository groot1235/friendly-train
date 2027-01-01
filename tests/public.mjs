import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const port = 42000 + Math.floor(Math.random() * 8000);
const origin = "http://localhost:" + port;
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "localhost",
    "-p",
    String(port),
  ],
  {
    windowsHide: true,
    stdio: "ignore",
    env: {
      ...process.env,
      DATABASE_URL: "",
      DATABASE_URL_UNPOOLED: "",
      TRIGGER_SECRET_KEY: "",
      OPENROUTER_API_KEY: "",
      TAVILY_API_KEY: "",
      DODO_PAYMENTS_API_KEY: "",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
);
let browser;
try {
  for (let retry = 0; retry < 12; retry++) {
    if (server.exitCode !== null) throw Error("Server failed to start");
    if (
      await fetch(origin + "/robots.txt", {
        redirect: "manual",
        signal: AbortSignal.timeout(3000),
      }).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  for (const route of ["/", "/pricing", "/terms", "/refund", "/privacy"]) {
    const response = await page.goto(origin + route, {
      waitUntil: "domcontentloaded",
    });
    assert.equal(response.status(), 200, route);
    await page.locator("h1").first().waitFor({ timeout: 10000 });
    console.log(route, "OK");
  }
  for (const route of ["/sitemap.xml", "/robots.txt", "/icon.svg"]) {
    assert.equal((await fetch(origin + route)).status, 200, route);
  }
  const guarded = await fetch(origin + "/dashboard", { redirect: "manual" });
  assert.ok(
    [302, 303, 307, 308, 401, 403, 404].includes(guarded.status),
    "Dashboard must be protected",
  );
  const exported = await fetch(
    origin + "/api/campaigns/12345678-1234-4234-8234-123456789012/export",
    { redirect: "manual" },
  );
  assert.equal(exported.status, 401);
  console.log("Metadata and signed-out dashboard/export checks passed");
} finally {
  await browser?.close();
  server.kill();
}
