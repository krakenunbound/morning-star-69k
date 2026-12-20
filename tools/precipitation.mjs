import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";

const exe = process.argv[2] || "target/release/morning-star-69k.exe";

const server = spawn(exe, ["--server", "--quick"], { windowsHide: true });
let browser;
try {
  const out = await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Host failed to start. Check port 47821.");
    }),
  ]);
  const url = out[0].toString().trim().split(/\s+/)[1];

  async function table(order) {
    const resp = await fetch(new URL("/table", url), {
      headers: { "X-Table": new URL(url).hash.slice(1) },
      method: order ? "POST" : "GET",
      body: order ? JSON.stringify(order) : undefined,
    });
    assert(resp.ok, resp.statusText);
    return (await resp.json()).game;
  }
  browser = await chromium.launch({
    channel: "msedge",
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error" || m.text().includes("Using classic miniature")) {
      errors.push(m.text());
      console.error(m.text().slice(0, 1200));
    }
  });
  // Compare the actual framebuffer immediately before and after drawing
  // the rain, so ripples, fluttering flags and moving fog do not count.
  await page.setViewportSize({ width: 1100, height: 720 });
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const draw = proto.drawArrays;
    proto.drawArrays = function (mode, first, count) {
      if (!window.probeRain || mode !== this.LINES || count < 5000)
        return draw.call(this, mode, first, count);
      function sample(gl) {
        const data = new Uint8Array(760 * 470 * 4);
        gl.readPixels(245, 110, 760, 470, gl.RGBA, gl.UNSIGNED_BYTE, data);
        return data;
      }
      const a = sample(this);
      draw.call(this, mode, first, count);
      const b = sample(this);
      let changed = 0;
      for (let i = 0; i < a.length; i += 4)
        if (b[i + 2] - a[i + 2] >= 10) changed++;
      window.probeRain.push(changed);
      if (window.probeRain.length >= 4) {
        window.sampleRain = window.probeRain;
        window.probeRain = null;
      }
    };
  });
  for (const scene of [0, 6]) {
    const g = await table();
    await table({
      rev: g.rev,
      action: "reset",
      scene,
      weather: { kind: "rain", level: 3, auto: false },
    });
    await page.goto(url);
    await page.waitForSelector("#force button");
    for (const name of ["home", "top", "focus", "orbit"]) {
      if (name === "orbit") {
        await page.mouse.move(460, 320);
        await page.mouse.down();
        await page.mouse.move(732, 263, { steps: 8 });
        await page.mouse.up();
      } else await page.click("#" + name);
      await page.waitForTimeout(600);
      await page.evaluate(() => {
        window.probeRain = [];
        window.sampleRain = null;
      });
      await page.waitForFunction(() => window.sampleRain, null, {
        timeout: 12000,
      });
      const result = await page.evaluate(() => window.sampleRain);
      console.log(scene, name, result);
      assert(Math.min(...result) > 50, "Sparse precipitation in " + name);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
