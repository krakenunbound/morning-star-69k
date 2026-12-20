import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
const server = spawn(
  process.argv[2] || "target/debug/morning-star-69k.exe",
  ["--server", "--quick"],
  { windowsHide: true },
);
let browser;
try {
  const url = (await once(server.stdout, "data"))[0]
    .toString()
    .trim()
    .split(/\s+/)[1];
  browser = await chromium.launch({
    channel: "msedge",
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type()))
      console.log(m.text().slice(0, 220));
  });
  page.on("pageerror", (e) => console.error(e));
  await page.goto(url);
  await page.waitForTimeout(1500);
  console.log((await page.locator("body").innerText()).slice(0, 180));
  await page.waitForSelector(".tag", { timeout: 15000 });
  await page.waitForTimeout(1100);
  await page.screenshot({ path: "work/board.jpg" });
  if ((await page.getAttribute("#grid", "aria-pressed")) === "true")
    await page.click("#grid");
  await page.keyboard.press("g");
  assert.equal(await page.getAttribute("#grid", "aria-pressed"), "true");
  await page.waitForSelector("#toast:empty", { state: "attached" });
  await page.screenshot({ path: "work/hex.jpg" });
  await page.click("#grid");
  assert.equal(await page.getAttribute("#grid", "aria-pressed"), "false");
  await page.waitForSelector("#toast:empty", { state: "attached" });
  await page.click("#focus");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "work/zoom.jpg" });
  await page.click("#home");
  await page.click("#top");
  await page.click("#grid");
  await page.waitForSelector("#toast:empty", { state: "attached" });
  await page.screenshot({ path: "work/overhead.jpg" });
  await page.click("#grid");
  await page.click("#home");
  await page.click("[data-order=fire]");
  await page.locator(".tag").nth(4).click();
  await page.waitForSelector("[data-order=fire]:disabled");
  await page.click("#link");
  await page.selectOption("#cmd-mode", "hotseat");
  await page.click("#switch");
  assert.equal(
    await page
      .locator("#network")
      .innerText()
      .then((v) => v.toLowerCase()),
    "hotseat",
  );
  await page.click("#end");
  await page.waitForSelector('[data-id="4"]');
  await page.click("#focus");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "work/boss.jpg" });
  await page.click('[data-id="5"]');
  await page.click("#focus");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "work/boy.jpg" });
  console.log("Battle smoke test passed");
} finally {
  await browser?.close();
  server.kill();
}
