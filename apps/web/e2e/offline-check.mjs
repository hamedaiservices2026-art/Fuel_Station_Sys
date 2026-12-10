/* global process, console, fetch, setTimeout, localStorage, navigator */
// The brief's offline checks on the built app, on an emulated phone (release 2, ADR 0013).
// Run: pnpm --filter @okten/web build && node e2e/offline-check.mjs [screenshot-folder]
// Uses the Playwright that is installed on the machine; it serves dist/ with vite preview.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

// The machine's Playwright (resolved like require), not a project dependency.
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const port = 4319;
const server = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort"], {
  stdio: "ignore",
});
const base = `http://localhost:${port}/`;
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`);
  console.log(`ok - ${what}`);
};

try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices["iPhone 13"], locale: "en" });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem("okten.lang", "en"));
  await page.goto(base);
  check(
    (await page.locator('link[rel="manifest"]').count()) === 1,
    "the app has a manifest, so it can be added to the home screen",
  );
  await page.evaluate(() => navigator.serviceWorker.ready);
  check(true, "the service worker is installed");

  // A station supervisor raises a request with no signal: kept on the phone, then sent.
  await page.getByRole("button", { name: /^ST-001 ·/ }).click();
  await page.getByLabel("Pretend there is no signal").check();
  check(
    await page.getByText("No signal", { exact: true }).isVisible(),
    "the bar shows there is no signal",
  );
  await page.getByLabel("Loads 95").fill("1");
  const balance = page
    .locator("tr", { has: page.getByLabel("Loads 95") })
    .getByRole("textbox")
    .nth(2);
  await balance.fill("20000");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.getByText(/Saved on this phone/).waitFor();
  check(true, "a request raised without a signal is saved on the phone");
  check(
    await page
      .getByTestId("outbox")
      .getByText(/Waiting to send/)
      .isVisible(),
    "the bar counts it as waiting to send",
  );
  if (shots) await page.screenshot({ path: `${shots}/1-offline-request-waiting.png` });
  await page.getByLabel("Pretend there is no signal").uncheck();
  await page.getByTestId("request-1001").waitFor();
  check(
    (await page
      .getByTestId("outbox")
      .getByText(/Waiting to send/)
      .count()) === 0,
    "with the signal back it is sent and the request gets its number",
  );
  if (shots) await page.screenshot({ path: `${shots}/2-sent.png` });

  // The app opens with no network at all: its files come from the phone.
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: /^ST-001 ·/ }).waitFor();
  check(true, "the app opens in flight mode");
  await browser.close();
  console.log("all offline checks passed");
} finally {
  server.kill();
}
