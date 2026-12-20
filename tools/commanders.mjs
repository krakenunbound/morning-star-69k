import { chromium } from "playwright";
import assert from "node:assert/strict";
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
  const errors = [];
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      console.log(m.text().slice(0, 800));
      errors.push(m.text().slice(0, 100));
    }
  });

  const headers = { "X-Table": new URL(url).hash.slice(1) };
  const game = async () =>
    (await (await fetch(new URL("/table", url), { headers })).json()).game;
  await page.addInitScript(() => {
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...rest) =>
      interval(fn, ms === 950 ? 200 : ms, ...rest);
  });
  await page.goto(url);
  await page.waitForSelector(".tag");
  const shot = async (name) => {
    await page.waitForTimeout(650);
    await page.screenshot({ path: "work/" + name + ".jpg", quality: 94 });
  };
  await page.click("#restart");
  await page.selectOption("#sky", "clear");
  await page.click("#confirm");
  await page.waitForTimeout(8000);
  await shot("deployment");
  await page.click('[data-id="8"]');
  await page.click("#focus");
  await shot("rampart");
  await page.click("#home");
  await page.click("#restart");
  await page.selectOption("#cmd-army", "1");
  await page.selectOption("#cmd-blue", "3");
  await page.selectOption("#environment", "1");
  await page.selectOption("#sky", "clear");
  await Promise.all([page.waitForEvent("load"), page.click("#confirm")]);
  await page.waitForSelector(".tag");
  await page.waitForSelector("#end:enabled", { timeout: 25000 });
  assert.equal((await game()).turn, 1);
  await shot("crossing");
  await page.click('[data-id="9"]');
  await page.click("#focus");
  await shot("scrappa");
  await page.click("#home");
  await page.click("#restart");
  await page.selectOption("#cmd-mode", "watch");
  await page.selectOption("#cmd-red", "2");
  await page.selectOption("#cmd-blue", "0");
  await shot("commanders");
  await page.click("#confirm");
  await page.click("#pause");
  await page.waitForTimeout(500);
  const before = await game();
  await page.waitForTimeout(800);
  assert.equal((await game()).rev, before.rev);
  await page.click("#pause");
  await page.waitForFunction(
    () => document.querySelector("dialog").open,
    null,
    { timeout: 85000 },
  );
  const final = await game();
  assert.notEqual(final.winner, null);
  assert.deepEqual(errors, []);
  console.log(
    "Ork command, both vehicles, pause, autoplay passed",
    final.score,
    final.winner,
    final.round,
  );
} finally {
  await browser?.close();
  server.kill();
}
