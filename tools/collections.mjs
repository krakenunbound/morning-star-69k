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

  const loaded = new Set();
  page.on("response", (res) => {
    if (res.url().includes("/miniatures/") && res.ok())
      loaded.add(res.url().split("/").at(-1));
  });
  page.on("console", (m) => {
    if (m.text().includes("Using classic miniature")) errors.push(m.text());
  });
  await page.goto(url);
  await page.waitForSelector(".tag");
  const shot = async (name) => {
    await page.waitForTimeout(550);
    await page.screenshot({ path: "work/" + name + ".jpg", quality: 93 });
  };
  await page.click("#link");
  await page.selectOption("#cmd-mode", "hotseat");
  await page.click("#switch");
  for (const set of [0, 1, 2, 3, 4]) {
    await page.click("#restart");
    assert.equal(await page.locator("#collection option").count(), 5);
    await page.selectOption("#collection", String(set));
    await page.selectOption("#sky", "clear");
    if (set === 0) {
      await shot("selection");
      await page.click("#confirm");
      await page.waitForTimeout(8200);
    } else {
      await Promise.all([page.waitForEvent("load"), page.click("#confirm")]);
      await page.waitForSelector(".tag");
    }
    assert.equal((await game()).collection, set);
    assert.equal(await page.locator(".tag").count(), 10);
    await shot("art" + set);
    if (set === 4) break;
    for (const i of set === 0
      ? [0, 1, 2, 3, 8, 4, 5, 6, 7, 9]
      : set === 1
        ? [3, 8, 4, 5, 7, 9]
        : [8, 9]) {
      if (i >= 4 && i !== 8 && (await game()).turn === 0) {
        await page.click("#end");
        await page.waitForSelector('[data-id="4"]');
      }
      await page.click('[data-id="' + i + '"]');
      await page.click("#focus");
      await shot("art" + set + "-" + i);
    }
    console.log("Checked set", set, loaded.size, "unique models");
  }
  assert.equal(loaded.size, 19);
  assert.deepEqual(errors, []);
  console.log("All collections loaded, no fallback or render errors");
} finally {
  await browser?.close();
  server.kill();
}
