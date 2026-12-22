// Captures real UI states from the local preview (fictional data) as PNG assets.
import { chromium } from "playwright-core";
import fs from "node:fs";

const OUT = "assets";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "msedge" });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 3200 },
  deviceScaleFactor: 2,
});
const page = await ctx.newPage();
const shot = async (locator, name) => {
  await locator.first().screenshot({ path: `${OUT}/${name}.png` });
  console.log("saved", name);
};
const col = page.locator(".sim-main-col");

await page.goto("http://127.0.0.1:4173/A/");
await page.waitForSelector("#analyze");
await page.waitForTimeout(1200);
await shot(col, "01-start");

await page.click("#analyze");
await page.waitForSelector('[aria-label="Assessment summary"]', { timeout: 20000 });
await page.waitForTimeout(800);
await shot(page.locator('[aria-label="Assessment summary"]'), "02-summary");
await shot(col, "03-after-analyze");

const firstCard = page.locator("article").first();
await firstCard.getByRole("button", { name: /View details/ }).click();
await page.waitForTimeout(600);
await shot(firstCard, "04-finding-open");

await page.getByRole("button", { name: "Send and continue" }).first().click();
const gaps = page.locator('[aria-label="AI-found gaps"]');
await gaps.getByText(/second AI pass|Not independently reviewed|No additional gaps/).waitFor({ timeout: 90000 });
await page.waitForTimeout(600);
await shot(gaps, "05-ai-gaps");
const gapCard = gaps.locator("article").first();
await gapCard.getByRole("button", { name: /View details/ }).click();
await page.waitForTimeout(600);
await shot(gaps, "06-ai-gaps-open");
await shot(col, "07-full-with-ai");

await firstCard.getByRole("button", { name: "Create follow-up…" }).click();
const form = page.locator('[aria-label="Follow-up"]');
await form.waitFor();
await page.waitForTimeout(600);
await shot(form, "08-followup-form");
await form.getByRole("button", { name: "Create follow-up", exact: true }).click();
await page.waitForTimeout(2500);
await shot(page.locator('[aria-label="Follow-up"], [role="status"]'), "09-followup-done");

await page.getByRole("button", { name: /DEMO-2 Owner/ }).click();
await page.waitForTimeout(500);
await page.locator("#analyze").click();
await page.waitForTimeout(3000);
await shot(col, "10-after-owner-fixed");
await browser.close();
