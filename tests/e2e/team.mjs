// Email confirmation, Word/photo uploads, teams and shared folders, error capture.
// Run against a server started with RESEND_API_KEY=log and AI_PROVIDER=mock:
//   node tests/e2e/team.mjs [baseUrl]
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import postgres from "postgres";
import { config } from "dotenv";

config({ path: ".env.local" });
const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT = "tests/e2e/screens";
const sql = postgres(process.env.DATABASE_URL, { prepare: false });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const assert = (c, m) => { if (!c) throw new Error("ASSERT: " + m); };
const step = (s) => console.log("•", s);
const sha = (s) => createHash("sha256").update(s).digest("hex");

async function signup(page, email, next) {
  await page.goto(`${BASE}/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', "correct-horse-1");
  await page.click("form.card button.btn-ink");
}

const owner = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
const errors = [];
owner.on("pageerror", (e) => errors.push(e.message));
const ownerEmail = `owner+${Date.now()}@example.com`;
await signup(owner, ownerEmail);
await owner.waitForURL(`${BASE}/app`);
await owner.waitForSelector("text=Confirm your email to start uploading");
assert(await owner.locator('[role="button"][aria-disabled="true"]').count(), "uploader disabled until confirmed");
const [{ n: sent }] = await sql`select count(*)::int n from email_verifications v join users u on u.id = v.user_id where u.email = ${ownerEmail}`;
assert(sent === 1, "verification token stored");
const r = await owner.request.post(`${BASE}/api/documents`, { data: { filename: "x.pdf", byteSize: 10, outputLanguage: "en", idempotencyKey: "abcdefgh1", pages: ["x".repeat(300)] }, headers: { origin: BASE } });
assert(r.status() === 403 && (await r.json()).error === "verify_email", "API refuses unconfirmed uploads");
step("unconfirmed account cannot upload");

const vt = "e2e-verify-token-" + Date.now() + "-abcdefgh";
await sql`insert into email_verifications (id, user_id, expires_at) select ${sha(vt)}, id, now() + interval '1 day' from users where email = ${ownerEmail}`;
await owner.goto(`${BASE}/verify?token=${vt}`);
await owner.waitForSelector("h1:has-text('Email confirmed')");
await owner.goto(`${BASE}/app`);
assert((await owner.locator("text=Confirm your email to start uploading").count()) === 0, "banner gone");
step("email confirmed by link");

await owner.setInputFiles('input[type="file"]', "tests/fixtures/contract-en.docx");
await owner.waitForURL(/\/app\/d\//, { timeout: 30000 });
await owner.waitForSelector("article h1", { timeout: 120000 });
const docxUrl = owner.url();
const docxId = docxUrl.split("/").pop();
const art = await owner.textContent("article");
assert(art.includes("Word file, split into") && art.includes("§"), "Word file cites sections");
await owner.screenshot({ path: `${OUT}/20-docx-brief.png` });
step("Word file summarised with section references");

await owner.goto(`${BASE}/app`);
await owner.setInputFiles('input[type="file"]', "tests/fixtures/memo-photo.jpg");
await owner.waitForURL(/\/app\/d\//, { timeout: 60000 });
await owner.waitForSelector("article h1", { timeout: 120000 });
const [{ st }] = await sql`select source_type st from documents where id = ${owner.url().split("/").pop()}`;
assert(st === "image", "photo stored as image document");
step("photo read and summarised");

// Simulate an active Business subscription for the owner.
await sql`update users set plan = 'business', plan_status = 'active', plan_interval = 'month', current_period_end = now() + interval '30 days' where email = ${ownerEmail}`;
await owner.goto(`${BASE}/app/settings`);
await owner.fill('#team input[name="name"]', "Acme Legal");
await owner.click('#team button:has-text("Create team")');
await owner.waitForSelector('#team :text("Acme Legal")');
const memberEmail = `member+${Date.now()}@example.com`;
await owner.fill('#team input[name="email"]', memberEmail);
await owner.click('#team button:has-text("Send invite")');
await owner.waitForSelector('#team input[readonly]');
const link = await owner.inputValue('#team input[readonly]');
assert(link.includes("/invite?token="), "invite link shown");
await owner.screenshot({ path: `${OUT}/21-team-settings.png`, fullPage: true });
step("team created and invite sent");

// Share the Word document into the team folder.
await owner.goto(docxUrl);
const folderOpt = owner.locator("select option").nth(1);
await owner.selectOption("select", { value: await folderOpt.getAttribute("value") });
await owner.waitForTimeout(1500);
const [{ folder }] = await sql`select folder_id folder from documents where id = ${docxId}`;
assert(folder, "document moved into the team folder");
step("document shared into team folder");

const member = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
await member.goto(link);
await member.waitForSelector("h1:has-text('Join Acme Legal')");
await member.click('a:has-text("Start free")');
await member.fill('input[name="email"]', memberEmail);
await member.fill('input[name="password"]', "correct-horse-1");
await member.click("form.card button.btn-ink");
await member.waitForURL(/\/invite\?token=/);
await member.click('button:has-text("Join the team")');
await member.waitForURL(`${BASE}/app?joined=1`);
assert((await member.locator("text=Confirm your email").count()) === 0, "joining by invite confirms the email");
await member.click(`nav a:has-text("Shared")`);
await member.waitForSelector(`text=by owner`);
await member.screenshot({ path: `${OUT}/22-member-folder.png` });
await member.goto(docxUrl);
await member.waitForSelector("article h1", { timeout: 30000 });
assert((await member.locator('button:has-text("Delete")').count()) === 0, "members can't delete others' documents");
const del = await member.request.delete(`${BASE}/api/documents/${docxId}`, { headers: { origin: BASE } });
assert(del.status() === 403, "API refuses member delete");
const [{ plan }] = await sql`select plan from users where email = ${memberEmail}`;
assert(plan === "free", "member's own plan untouched");
await member.goto(`${BASE}/app/settings`);
await member.waitForSelector("text=Business");
step("member joined, sees the shared document read-only, gets Business limits");

// A private document of the owner stays private.
const photoId = (await sql`select d.id from documents d join users u on u.id = d.user_id where u.email = ${ownerEmail} and d.source_type = 'image'`)[0].id;
const priv = await member.request.get(`${BASE}/api/documents/${photoId}`);
assert(priv.status() === 404, "private documents stay private");
step("private documents not visible to the team");

const ce = await owner.request.post(`${BASE}/api/client-errors`, { data: { message: "e2e boom " + Date.now(), path: "/app/d/123?x=1" } });
assert(ce.status() === 204, "client error accepted");
const [{ c }] = await sql`select count(*)::int c from app_errors where message like 'e2e boom%'`;
assert(c >= 1, "client error recorded");
const man = await owner.request.get(`${BASE}/manifest.webmanifest`);
assert(man.ok() && (await man.json()).display === "standalone", "web app manifest");
step("error capture and app manifest ok");

assert(errors.length === 0, "no page errors: " + errors.join(" | "));
await browser.close();
await sql.end();
console.log("TEAM E2E PASSED");
