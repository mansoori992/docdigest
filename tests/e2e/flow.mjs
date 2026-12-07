// End-to-end smoke test: node tests/e2e/flow.mjs [baseUrl]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT = "tests/e2e/screens";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const step = (s) => console.log("•", s);
const assert = (c, m) => { if (!c) throw new Error("ASSERT: " + m); };

await page.goto(BASE);
await page.screenshot({ path: `${OUT}/01-landing.png`, fullPage: true });
step("landing ok");

const email = `e2e+${Date.now()}@example.com`;
await page.goto(`${BASE}/signup`);
await page.fill('input[name="email"]', email);
await page.fill('input[name="password"]', "correct-horse-1");
await page.click('form.card button.btn-ink');
await page.waitForURL(`${BASE}/app`);
step("signup ok " + email);

// bad files
for (const [file, expect] of [["not-a-pdf.pdf", "We can read PDF"], ["encrypted.pdf", "password"]]) {
  await page.setInputFiles('input[type="file"]', `tests/fixtures/${file}`);
  await page.waitForFunction((e) => document.querySelector('p[role="alert"]')?.textContent?.includes(e), expect, { timeout: 20000 }).catch(() => {});
  const msg = (await page.textContent('p[role="alert"]')) ?? "";
  assert(msg.includes(expect), `${file} -> ${msg}`);
  step(`${file} rejected: ${msg.trim()}`);
}

await page.setInputFiles('input[type="file"]', "tests/fixtures/rfp-en.pdf");
await page.waitForURL(/\/app\/d\//, { timeout: 30000 });
await page.waitForSelector("article h1", { timeout: 120000 });
step("summary ready");
await page.screenshot({ path: `${OUT}/02-doc.png`, fullPage: true });

const chip = page.locator("article button[aria-expanded]").first();
await chip.click();
await page.screenshot({ path: `${OUT}/03-evidence.png` });

await page.fill('input[aria-label]', "When are proposals due?");
await page.click('aside button:has-text("Ask")');
await page.waitForSelector("aside p.font-semibold", { timeout: 60000 });
await page.waitForFunction(() => !document.querySelector("aside")?.textContent?.includes("Reading the relevant"), null, { timeout: 60000 });
step("question answered: " + (await page.locator("aside .whitespace-pre-line").first().textContent()).slice(0, 120));

await page.click('button[data-brief-lang="ar"]');
await page.waitForSelector('article[dir="rtl"]', { timeout: 120000 });
step("arabic brief ready");
await page.screenshot({ path: `${OUT}/04-doc-ar.png`, fullPage: true });

const [dl] = await Promise.all([page.waitForEvent("download"), page.click('a:has-text(".md")')]);
step("export downloaded: " + dl.suggestedFilename());

await page.goto(`${BASE}/app`);
await page.screenshot({ path: `${OUT}/05-dashboard.png`, fullPage: true });

// Scanned PDF: pages are rendered in the browser and read by the OCR endpoint.
const ocrCalls = [];
page.on("request", (r) => r.url().endsWith("/api/ocr") && ocrCalls.push(r.postDataJSON()?.page));
await page.setInputFiles('input[type="file"]', "tests/fixtures/scanned.pdf");
await page.waitForURL(/\/app\/d\//, { timeout: 60000 });
await page.waitForSelector("article h1", { timeout: 120000 });
assert(ocrCalls.length > 0, "scanned pages were sent for OCR");
step(`scanned pdf read via OCR (${ocrCalls.length} page(s)) and summarized`);
await page.goto(`${BASE}/app`);

// Arabic UI + Arabic doc
await page.click('button[aria-label="Switch language"]');
await page.waitForSelector('html[dir="rtl"]');
await page.setInputFiles('input[type="file"]', "tests/fixtures/report-ar.pdf");
await page.waitForURL(/\/app\/d\//, { timeout: 30000 });
await page.waitForSelector("article h1", { timeout: 120000 });
await page.screenshot({ path: `${OUT}/06-ar-ui-doc.png`, fullPage: true });
step("arabic doc ok");

await page.goto(`${BASE}/app/settings`);
await page.screenshot({ path: `${OUT}/07-settings.png`, fullPage: true });
await page.goto(`${BASE}/`);
await page.screenshot({ path: `${OUT}/08-landing-ar.png`, fullPage: true });

// mobile
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const mp = await m.newPage();
await mp.goto(BASE);
await mp.screenshot({ path: `${OUT}/09-mobile.png`, fullPage: true });

console.log("console errors:", errors.length ? errors : "none");
await browser.close();
console.log("E2E PASSED");
