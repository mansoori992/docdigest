// Password reset smoke test: node tests/e2e/reset.mjs [baseUrl]  (needs DATABASE_URL of the same server)
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import postgres from "postgres";
import { config } from "dotenv";

config({ path: ".env.local" });
const BASE = process.argv[2] ?? "http://localhost:3000";
const sql = postgres(process.env.DATABASE_URL, { prepare: false });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext()).newPage();
const assert = (c, m) => { if (!c) throw new Error("ASSERT: " + m); };
const step = (s) => console.log("•", s);

const email = `reset+${Date.now()}@example.com`;
await page.goto(`${BASE}/signup`);
await page.fill('input[name="email"]', email);
await page.fill('input[name="password"]', "old-password-1");
await page.click("form.card button.btn-ink");
await page.waitForURL(`${BASE}/app`);
await page.context().clearCookies();
step("signed up and logged out");

await page.goto(`${BASE}/login`);
await page.click('a[href="/forgot"]');
await page.waitForURL(`${BASE}/forgot`);
await page.waitForSelector('h1:has-text("Reset your password")');
await page.fill('input[name="email"]', email);
await page.click("form.card button.btn-ink");
await page.waitForSelector('p[role="status"], p[role="alert"]'); console.log((await page.textContent("form.card")));
const [{ n }] = await sql`select count(*)::int as n from password_resets r join users u on u.id = r.user_id where u.email = ${email}`;
assert(n === 1, "one reset token stored");
step("reset requested, token stored (hashed)");

// Use a known token for the rest of the flow.
const token = "e2e-known-token-" + Date.now() + "-abcdefgh";
await sql`insert into password_resets (id, user_id, expires_at) select ${createHash("sha256").update(token).digest("hex")}, id, now() + interval '1 hour' from users where email = ${email}`;
await page.goto(`${BASE}/reset?token=${token}`);
await page.fill('input[name="password"]', "new-password-2");
await page.click("form.card button.btn-ink");
await page.waitForURL(`${BASE}/app`);
step("password changed and logged in");

await page.context().clearCookies();
await page.goto(`${BASE}/reset?token=${token}`);
await page.fill('input[name="password"]', "another-password-3");
await page.click("form.card button.btn-ink");
await page.waitForSelector('p[role="alert"]');
assert((await page.textContent('p[role="alert"]')).includes("invalid or has expired"), "token is single use");
step("used token rejected");

await page.goto(`${BASE}/login`);
await page.fill('input[name="email"]', email);
await page.fill('input[name="password"]', "old-password-1");
await page.click("form.card button.btn-ink");
await page.waitForSelector('p[role="alert"]');
assert((await page.textContent('p[role="alert"]')).includes("incorrect"), "old password rejected");
await page.goto(`${BASE}/login`);
await page.fill('input[name="email"]', email);
await page.fill('input[name="password"]', "new-password-2");
await page.click("form.card button.btn-ink");
await page.waitForURL(`${BASE}/app`).catch(async (e) => { console.log("form:", await page.textContent("form.card")); throw e; });
step("old password rejected, new password works");

await sql`delete from users where email = ${email}`;
await sql.end();
await browser.close();
console.log("RESET E2E PASSED");
