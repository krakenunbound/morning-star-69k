import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
const exe = process.argv[2] || "target/release/morning-star-69k.exe";
const gallery = process.env.MAP_CARDS === "1";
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
  await mkdir("work/worlds", { recursive: true });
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
  const page = await browser.newPage({
    viewport: gallery
      ? { width: 880, height: 398 }
      : { width: 1440, height: 900 },
  });
  if (gallery) {
    await mkdir("public/scenes", { recursive: true });
    await page.addInitScript(
      () =>
        location.protocol === "http:" &&
        localStorage.setItem("hexGrid", "false"),
    );
  }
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
  const snap = async (name) => {
    await page.waitForTimeout(660);
    await page.screenshot({
      path: "work/worlds/" + name + ".jpg",
      quality: 92,
    });
  };
  const list = process.argv.slice(3).length
    ? process.argv.slice(3).map(Number)
    : [6, 9, 3, 4, 5, 7, 8, 0, 1, 2];
  for (const scene of list) {
    const g = await table();
    const mission = scene === 1 || scene === 9 ? 2 : scene % 2;
    const factions =
      !gallery && scene === 6 && g.packs.some((p) => p.id === "tin-union")
        ? ["tin-union", ""]
        : ["", ""];
    const game = await table({
      rev: g.rev,
      action: "reset",
      scene,
      tier: 0,
      mission,
      layout: 0,
      factions,
      weather: {
        kind: gallery
          ? scene === 2
            ? "snow"
            : "clear"
          : ({ 0: "storm", 1: "clear", 2: "snow", 6: "rain", 7: "fog" }[
              scene
            ] ?? "clear"),
        level: scene === 7 ? 1 : 3,
        auto: false,
      },
    });
    assert.equal(game.scene, scene);
    assert.equal(game.mission, mission);
    assert(!game.ground.some(([kind]) => kind === "trench"));
    if (scene === 0) assert.deepEqual(game.ground, []);
    assert.equal(
      game.features.filter((k) => k === "water").length,
      scene === 1 ? 4 : 0,
    );
    assert.deepEqual(game.factions, factions);
    await page.goto(url);
    await page.waitForSelector("#force button", { timeout: 20000 });
    await page.waitForFunction(() => document.fonts.status === "loaded");
    assert.equal(await page.locator(".tag").count(), 10);
    assert.equal(await page.locator(".objective").count(), 3);
    if (gallery) {
      await page.addStyleTag({
        content: "body > :not(canvas) { display:none !important }",
      });
      await page.mouse.move(450, 211);
      await page.mouse.down();
      await page.mouse.move(
        460,
        [1, 7, 8].includes(scene) ? 204 : scene === 6 ? 189 : 179,
        { steps: 5 },
      );
      await page.mouse.up();
      await page.mouse.wheel(0, [1, 7, 8].includes(scene) ? -720 : -440);
      await page.waitForTimeout(1100);
      await page.screenshot({
        path: "public/scenes/" + scene + ".jpg",
        quality: 88,
      });
      await page.goto("about:blank");
      assert.deepEqual(errors, []);
      continue;
    }
    await snap(scene);
    console.log(
      scene,
      await page.locator("aside h1").innerText(),
      errors.length,
    );
    if (scene === 0) {
      await page.mouse.move(743, 376);
      await page.mouse.down();
      await page.mouse.move(840, 394, { steps: 12 });
      await page.mouse.up();
      await page.mouse.wheel(0, -415);
      await page.waitForTimeout(950);
      await snap("cinder-inspection");
      await page.click("#home");
    }
    if (scene === 6 || scene === 0 || scene === 3) {
      await page.keyboard.press("f");
      await snap(scene + "-focus");
      await page.click("#top");
      await snap(scene + "-top");
    }
    if (scene === 6) {
      await page.click("#restart");
      assert.equal(await page.locator("#environment option").count(), 10);
      assert.equal(await page.locator("#layout option").count(), 3);
      assert.equal(await page.locator("#mission option").count(), 3);
      assert.equal(await page.locator("#tier option").count(), 8);
      if (factions[0])
        assert.equal(await page.inputValue("#faction-0"), factions[0]);
      await page.waitForFunction(
        () => document.getElementById("mapView").naturalWidth > 0,
      );
      await snap("setup");
      await page.setViewportSize({ width: 960, height: 640 });
      await snap("small");
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.selectOption("#layout", "2");
      await page.selectOption("#mission", "1");
      await Promise.all([page.waitForEvent("load"), page.click("#confirm")]);
      await page.waitForSelector("#force button");
      const next = await table();
      assert.equal(next.layout, 2);
      assert.equal(next.mission, 1);
    }
    assert.deepEqual(errors, []);
    await page.goto("about:blank");
  }
} finally {
  await browser?.close();
  server.kill();
}
