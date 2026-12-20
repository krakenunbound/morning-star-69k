import { tracks, landscape } from "../src/client/terrain.js";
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
  const endpoint = new URL("/table", url);
  let { game } = await (await fetch(endpoint, { headers })).json();
  for (const scene of [1, 2])
    for (let tier of [0, 1, 2, 3, 5, 4]) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "reset",
          rev: game.rev,
          scene,
          tier,
          weather: { kind: "clear", level: 1, auto: false },
        }),
      });
      if (!res.ok) throw Error(await res.text());
      game = (await res.json()).game;
      const land = landscape(game);
      for (const [x, z] of [...game.goals, ...game.units.map((u) => u.p)])
        if (scene === 1 && Math.abs(x) < 1.7)
          assert(game.goals.some(([, v]) => Math.abs(v - z) <= 2.35));
        else assert.equal(land.elevation(x, z), 0);
      for (const [i, [x, z]] of game.walls.entries())
        if (game.features[i] === "ravine") assert(land.elevation(x, z) < -2);
      if (scene === 2) {
        const route = tracks(game);
        assert.equal(route.length, Math.round(game.size[1] * 4) + 1);
        for (const [x, z] of route) {
          for (const [a, b, w, d] of game.walls)
            assert(Math.abs(x - a) > w + 0.91 || Math.abs(z - b) > d + 0.91);
          for (const [a, b] of game.goals)
            assert(Math.hypot(x - a, z - b) > 1.9);
        }
        console.log("Clear route", game.size, route.length);
      }
    }
  await page.goto(url);
  await page.waitForSelector(".tag");
  async function shot(name) {
    await page.waitForTimeout(1300);
    await page.screenshot({ path: "work/" + name + ".jpg", quality: 94 });
  }
  async function rotate(x, y) {
    await page.mouse.move(690, 510);
    await page.mouse.down();
    await page.mouse.move(690 + x, 510 + y, { steps: 5 });
    await page.mouse.up();
  }
  await shot("front");
  await rotate(0, -90);
  await shot("low");
  await rotate(214, -65);
  await shot("side");
  await rotate(230, 0);
  await shot("reverse");
  await page.click("#restart");
  assert.equal(await page.locator("#tier option").count(), 8);
  assert.equal(await page.inputValue("#tier"), "4");
  assert.match(
    await page.locator("#tier option").nth(5).innerText(),
    /55\.4 × 47\.8/,
  );
  for (const tier of ["5", "2", "3"]) {
    await page.selectOption("#tier", tier);
    if (tier === "3") {
      assert.match(await page.locator("#area").innerText(), /3,048/);
      await shot("formats");
      await page.click("#confirm");
      await page.waitForFunction(() => !document.querySelector("dialog").open);
      await page.waitForTimeout(600);
    } else {
      await Promise.all([page.waitForEvent("load"), page.click("#confirm")]);
      await page.waitForSelector(".tag");
      await page.click("#top");
      await shot("format" + tier);
    }
    await page.click("#restart");
    assert.equal(await page.inputValue("#tier"), tier);
  }
  assert.deepEqual(errors, []);
  console.log("Terrain checks passed");
} finally {
  await browser?.close();
  server.kill();
}
