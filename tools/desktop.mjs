import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
const app = spawn(process.argv[2] || "target/debug/morning-star-69k.exe", [], {
  windowsHide: true,
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
      "--remote-debugging-port=47823 --remote-debugging-address=127.0.0.1",
  },
});
let browser;
try {
  for (let i = 0; i < 50 && !browser; i++) {
    await delay(300);
    if (app.exitCode !== null) throw Error("Desktop closed unexpectedly");
    try {
      browser = await chromium.connectOverCDP("http://127.0.0.1:47823", {
        timeout: 1500,
      });
    } catch {}
  }
  if (!browser) throw Error("No WebView2 test window");
  const page = browser.contexts()[0].pages()[0];
  await page.click("#confirm");
  await page.waitForSelector(".tag", { timeout: 18000 });
  const grid = page.locator("#grid");
  const before = await grid.getAttribute("aria-pressed");
  await page.keyboard.press("g");
  const changed = await grid.getAttribute("aria-pressed");
  if (before === changed) throw Error("Grid keyboard toggle failed");
  await page.reload();
  await page.waitForSelector(".tag");
  if ((await grid.getAttribute("aria-pressed")) !== changed)
    throw Error("Grid preference lost");
  await grid.click();
  await page.click("[data-order=move]");
  const size = await page.evaluate(() => [innerWidth, innerHeight]);
  await page.mouse.click(size[0] * 0.485, size[1] * 0.49);
  await page.waitForSelector("[data-order=move]:disabled", { timeout: 4500 });
  await page.click("#end");
  await page.waitForSelector("#end:disabled", { timeout: 3000 });
  await page.waitForSelector("#end:enabled", { timeout: 18000 });
  await page
    .getByText("ROUND 2 / 10", { exact: false })
    .waitFor({ timeout: 3000 });
  console.log(
    "Desktop rendered, moved and returned control after CPU turn",
    await page.locator("#score").innerText(),
  );
  await page.screenshot({ path: "work/desktop.jpg" });
} finally {
  await browser?.close();
  app.kill();
}
