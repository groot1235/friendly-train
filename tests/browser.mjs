// Offline component smoke test. Requires compiled Next CSS, esbuild, Playwright Core and Chrome.
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const { build } = require("esbuild");
const css = readdirSync(".next/static/chunks")
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(".next/static/chunks/" + f, "utf8"))
  .join("\n");
const entry = `
import React from "react";
import {createRoot} from "react-dom/client";
import {AppShell} from "./components/app/sidebar";
import {DashboardWorkspace} from "./components/dashboard/dashboard-workspace";
import {NewCampaignWizard} from "./components/campaigns/new-campaign-wizard";
import {BillingPanel} from "./components/billing/billing-panel";
import {ReviewQueue} from "./components/review/review-queue";
import {ExportPanel} from "./components/export/export-panel";
import {ExclusionsManager} from "./components/exclusions/exclusions-manager";
import {SmartleadSettings} from "./components/integrations/smartlead-settings";
import WorkspaceError from "./app/(app)/error";
import SelectOrg from "./app/select-org/page";
import Team from "./app/(app)/settings/team/page";
import Campaign from "./app/(app)/campaigns/[id]/page";
const root=createRoot(document.getElementById("root"));
const quota={label:"Lifetime trial · 50 remaining",planStatus:"trial",approvedCount:0,approvalLimit:50};
const id="12345678-1234-4234-8234-123456789012",name="UI test · Fictional leads";
const routes={
 populated:<DashboardWorkspace today="2026-12-31" overview={{...quota,needsReviewCount:0,rejectedCount:0,reviewedCount:0,approvalRate:null,campaigns:[{id,name,createdAt:"2026-12-31T00:00:00Z",status:"draft",totalRows:3,keptRows:2,droppedRows:1,approvedCount:0,rejectedCount:0,needsReviewCount:0,researchCompletedCount:0}]}}/>,
 dashboard:<div className="px-4"><DashboardWorkspace today="2026-12-31" overview={{...quota,campaigns:[]}}/></div>,
 new:<NewCampaignWizard excludedEmails={[]} excludedDomains={[]} alreadyContactedEmails={[]}/>,
 campaign:<Campaign params={Promise.resolve({id})} searchParams={Promise.resolve({})}/>,
 paid:<BillingPanel {...quota} planStatus="active" admin hasSubscriptionId monthlyQuota={1000}/>,
 billing:<BillingPanel {...quota} admin monthlyQuota={50}/>,
 review:<ReviewQueue campaignId={id} campaignName={name} initialLeads={[]} quotaLabel={quota.label}/>,
 export:<ExportPanel campaignId={id} totalRows={0} approvedCount={0} pushedCount={0} unpushedApprovedCount={0}/>,
 exclusions:<ExclusionsManager initialExclusions={[]}/>,
 integrations:<SmartleadSettings initialConnected={false}/>,
 team:<Team/>,select:<SelectOrg/>,
 retry:<WorkspaceError retry={()=>window.retried=true}/>
};
window.show=(route,dark)=>{window.theme=dark?"dark":"light";window.currentRoute=route;root.render(route==="select"?routes.select:<AppShell expectedOrg="fixture" key={route+dark} quota={quota} initialDark={dark}>{routes[route]}</AppShell>)};
`;
const stubs = `
export default "a";
export const cookies=()=>({get:()=>({value:window.theme})});
export const usePathname=()=>window.currentRoute==="dashboard"?"/dashboard":"/settings/billing";
export const useRouter=()=>({}),useAuth=()=>({isLoaded:true,orgId:"fixture"});
export const useOrganization=()=>({organization:{membersCount:2}});
export const OrganizationSwitcher=()=> "Very long fictional organization name for layout checks",UserButton=()=>null,OrganizationList=()=>"Select fixture",OrganizationProfile=()=>"Organization settings fixture";
export const workspaceRead=x=>x;\nexport const requireWorkspaceContext =()=>({orgId:"fixture"}),getOrCreateWorkspaceByClerkOrgId =()=>({id:"fixture"}),getWorkspaceQuotaSnapshot =()=>({label:"50 remaining"});
export const getCampaignById =()=>({id:"fixture",name:"UI test · Fictional leads",offer:"Test",icp:"Example",status:"draft",totalRows:0,keptRows:0,droppedRows:0}),getCampaignApprovedCount =()=>0,listLeadsByCampaign =()=>[],getCampaignResearchSummary =()=>({pending:0,failed:0,retryableCount:0,readyForReview:0,researching:0,noSource:0,totalApiCostCents:0});
export const notFound=()=>{throw Error("unexpected 404")};
`;
const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: process.cwd() },
  jsx: "automatic",
  write: false,
  bundle: true,
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fixtures",
      setup(b) {
        b.onResolve(
          { filter: /^(next\/|@clerk\/|@\/db\/|@\/lib\/auth)|\/actions$/ },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
          contents: args.path.endsWith("/actions")
            ? "module.exports={}"
            : stubs,
        }));
        // Await server components outside React DOM. Preserve the rendered JSX.
        b.onLoad({ filter: /page\.tsx$/ }, (args) => ({
          loader: "tsx",
          contents: readFileSync(args.path, "utf8")
            .replace(
              /async function (Team|Selector|CampaignDetailContent)\(/g,
              "function $1(",
            )
            .replaceAll("await ", "")
            .replace("Promise.all(", "workspaceRead(")
            .replace(
              "= params;",
              "= {id:'12345678-1234-4234-8234-123456789012'};",
            )
            .replace("= searchParams;", "= {};"),
        }));
      },
    },
  ],
});
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(3500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const file = new URL(route.request().url()).pathname;
    if (
      file.startsWith("/_next/static/media/") &&
      /^[-.\w]+$/.test(file.split("/").pop())
    )
      return route.fulfill({ path: ".next/" + file.slice(7) });
    return route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html><head></head><body><div id="root"></div></body></html>',
    });
  });
  await page.goto("http://fixture.local/");
  await page.addStyleTag({
    content:
      css +
      "\n:root{--font-geist-sans:Geist, sans-serif;--font-sans:Manrope,sans-serif}",
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  let count = 0;
  for (const [width, height] of [
    [1600, 765],
    [1440, 900],
    [1280, 720],
    [360, 800],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [375, 812],
  ]) {
    await page.setViewportSize({ width, height });
    for (const dark of [false, true])
      for (const route of [
        "dashboard",
        "populated",
        "new",
        "campaign",
        "review",
        "export",
        "billing",
        "paid",
        "exclusions",
        "integrations",
        "team",
        "select",
      ]) {
        await page.evaluate(([r, d]) => window.show(r, d), [route, dark]);
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        );
        const state = await page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          content: document.body.innerText,
          dark: document.body.classList.contains("dark"),
        }));
        assert.equal(errors.length, 0, route + errors.join(","));
        assert.ok(state.content.length > 5, route);
        assert.ok(
          state.width <= width + 1,
          route + " overflow " + width + " " + state.width,
        );
        if (route !== "select") assert.equal(state.dark, dark);
        else
          assert.equal(
            await page.locator("#root > .dark").count(),
            Number(dark),
          );
        if (route === "review") assert.match(state.content, /No drafts yet/);
        if (route === "paid") {
          await page
            .getByRole("button", { name: "Cancel subscription" })
            .click();
          const dialog = page.getByRole("alertdialog");
          await dialog.waitFor();
          await page.waitForFunction(() =>
            document
              .querySelector('[role="alertdialog"]')
              ?.getAnimations()
              .every((a) => a.playState === "finished"),
          );
          const box = await dialog.boundingBox();
          assert.ok(
            box &&
              box.x >= 0 &&
              box.y >= 0 &&
              box.x + box.width <= width &&
              box.y + box.height <= height,
          );
          await page.getByRole("button", { name: "Keep subscription" }).click();
          await dialog.waitFor({ state: "hidden" });
        }
        if (route === "dashboard") {
          assert.match(state.content, /Create your first campaign/);
          assert.doesNotMatch(state.content, /Daily imports/);
          await page.locator("summary").first().click();
          assert.match(await page.innerText("body"), /Nothing is saved/);
        }
        if (route === "populated") {
          const tabs = page
            .getByRole("group", { name: "Campaign views" })
            .getByRole("button");
          assert.equal(await tabs.count(), 5);
          assert.ok(
            await tabs.evaluateAll((items) =>
              items.every(
                (el) =>
                  el.getBoundingClientRect().right <= innerWidth &&
                  el.getBoundingClientRect().left >= 0,
              ),
            ),
          );
          await page
            .getByRole("button", { name: "Filter", exact: true })
            .click({ timeout: 3000 });
          const filter = page.locator("#filter-status");
          await filter.waitFor();
          const rect = await filter.boundingBox();
          assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width);
          await filter.selectOption("draft");
          await page.keyboard.press("Escape");
        }
        if (route === "new") {
          const next = page.getByText("Continue to upload");
          await next.click();
          assert.equal(await page.locator('[aria-invalid="true"]').count(), 3);
          for (const [field, value] of Object.entries({
            name: "Sample",
            offer: "A fictional example",
            icp: "Founders",
          }))
            await page.locator("#campaign-" + field).fill(value);
          assert.equal(await page.locator('[aria-invalid="true"]').count(), 0);
          await next.click();
          await page
            .locator("input[type=file]")
            .setInputFiles("public/unscrib-sample.csv");
          await page.locator("#map-email").waitFor({ timeout: 3000 });
          assert.equal(await page.locator("#map-email").inputValue(), "email");
          await page.locator("#map-email").selectOption("");
          await page.getByText("Preview cleanup").click();
          await page.getByRole("alert").waitFor({ timeout: 2000 });
          await page.locator("#map-email").selectOption("email");
          await page.getByText("Preview cleanup").click();
          await page
            .getByText(/Create campaign .*2 Leads/)
            .waitFor({ timeout: 3000 });
          await page.getByText("Back", { exact: true }).click();
          assert.equal(await page.locator("#map-email").inputValue(), "email");
          await page.getByText("Back", { exact: true }).click();
          assert.equal(
            await page.locator("#campaign-name").inputValue(),
            "Sample",
          );
        }
        count++;
      }
  }
  await page.evaluate(() => window.show("retry", false));
  await page.getByText("Try again", { exact: true }).click({ timeout: 3000 });
  assert.ok(await page.evaluate(() => window.retried));
  console.log(count, "layout checks passed and retry callback invoked");
} finally {
  await browser.close();
}
