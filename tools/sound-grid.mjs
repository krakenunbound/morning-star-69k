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
  const table = async () =>
    await (
      await fetch(new URL("/table", url), {
        headers: { "X-Table": new URL(url).hash.slice(1) },
      })
    ).json();
  browser = await chromium.launch({
    channel: "msedge",
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 100));
  });
  await page.addInitScript(() => {
    window.audioStarts = [];
    window.decoded = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.audioStarts.push(this.buffer.duration);
      return start.apply(this, args);
    };
    const decode = AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData = async function (...args) {
      const result = await decode.apply(this, args);
      window.decoded++;
      return result;
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.track = this;
      return play.call(this);
    };
  });
  await page.goto(url);
  await page.waitForSelector(".tag");
  await page.click("#mixer");
  await page.waitForFunction(
    () => window.track?.currentTime > 0.1 && window.decoded === 43,
    null,
    { timeout: 10000 },
  );
  assert.equal(await page.locator("#track option").count(), 10);
  assert.equal(await page.locator("[data-bus]").count(), 7);
  await page.locator("[data-bus=Music]").press("ArrowRight");
  await page.locator("[data-bus=Radio]").press("ArrowLeft");
  await page.click("#nextMusic");
  await page.waitForFunction(() => window.track.currentTime > 0.18);
  await page.screenshot({ path: "work/mixer.jpg" });
  await page.click("#muteMix");
  assert(await page.evaluate(() => window.track.paused));
  await page.click("#muteMix");
  await page.waitForFunction(() => !window.track.paused);
  await page.click("#close");
  await page.click("#top");
  if ((await page.getAttribute("#grid", "aria-pressed")) === "false")
    await page.click("#grid");
  await page.click("[data-order=move]");
  await page.mouse.move(1042, 477);
  await page.waitForFunction(() =>
    document.querySelector("#distance")?.textContent.includes("Unavailable"),
  );
  await page.mouse.move(684, 436);
  await page.waitForFunction(() =>
    document.querySelector("#distance")?.textContent.includes("Clear"),
  );
  await page.waitForSelector("#toast:empty", { state: "attached" });
  await page.screenshot({ path: "work/moving.jpg" });
  const n = await page.evaluate(() => window.audioStarts.length);
  await page.mouse.click(684, 436);
  await page.waitForSelector("[data-order=move]:disabled");
  assert.deepEqual((await table()).game.units[0].p, [-4, 0]);
  assert((await page.evaluate(() => window.audioStarts.length)) >= n + 2);
  await page.click("[data-order=blast]");
  await page.locator(".tag").nth(4).click();
  await page.waitForSelector("[data-order=blast]:disabled");
  console.log(
    "Playback, mixer, movement and blast passed",
    await page.evaluate(() => [window.decoded, window.audioStarts.length]),
  );
  for (const tier of [1, 2]) {
    await page.click("#restart");
    await page.selectOption("#tier", String(tier));
    await Promise.all([page.waitForEvent("load"), page.click("#confirm")]);
    await page.waitForSelector(".tag");
    await page.click("#top");
    await page.waitForTimeout(450);
    await page.screenshot({ path: "work/size" + tier + ".jpg" });
    assert.equal((await table()).game.size[0], [30, 44, 60][tier]);
    await page.click("#mixer");
    assert.equal(await page.inputValue("[data-bus=Music]"), "24");
    assert.equal(await page.inputValue("[data-bus=Radio]"), "59");
    await page.click("#close");
  }
  assert.deepEqual(errors, []);
  console.log("Larger decks and saved preferences passed");
} finally {
  await browser?.close();
  server.kill();
}
