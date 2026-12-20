import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const server = spawn(
  process.argv[2] || "target/release/morning-star-69k.exe",
  ["--server"],
  { windowsHide: true },
);
let browser;
try {
  const url = (await once(server.stdout, "data"))[0]
    .toString()
    .trim()
    .split(/\s+/)[1];
  const state = async () =>
    (
      await fetch(new URL("/table", url), {
        headers: { "X-Table": new URL(url).hash.slice(1) },
      })
    ).json();
  const before = await state();
  assert.equal(before.phase, "setup");
  assert(!before.game && !before.invite);
  browser = await chromium.launch({
    channel: "msedge",
    args: ["--enable-unsafe-swiftshader"],
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await mkdir("work/launch", { recursive: true });
  const snap = async (name) => {
    await p.waitForTimeout(300);
    await p.screenshot({ path: "work/launch/" + name + ".jpg", quality: 92 });
  };
  await p.goto(url);
  await p.waitForSelector("#confirm");
  await p.keyboard.press("Escape");
  assert(await p.locator("#confirm").isVisible());
  assert.equal(await p.locator("canvas").count(), 0);
  assert.equal(await p.inputValue("#length"), "standard");
  assert(await p.isChecked("#sudden"));
  assert(await p.isChecked("#scaleRounds"));
  assert.equal(await p.textContent("#lengthTotal"), "10 rounds");
  await p.selectOption("#tier", "4");
  assert.equal(await p.textContent("#lengthTotal"), "13 rounds");
  await p.selectOption("#mission", "2");
  assert.equal(await p.textContent("#lengthTotal"), "15 rounds");
  await snap("Travel allowance");
  await p.uncheck("#scaleRounds");
  for (const [choice, value] of [
    ["skirmish", "5 rounds"],
    ["extended", "20 rounds"],
    ["standard", "10 rounds"],
  ]) {
    await p.selectOption("#length", choice);
    assert.equal(await p.textContent("#lengthTotal"), value);
  }
  await p.check("#scaleRounds");
  await p.selectOption("#environment", "9");
  await p.selectOption("#mission", "2");
  await p.selectOption("#tier", "6");
  await p.selectOption("#sky", "fog");
  await p.selectOption("#level", "1");
  await snap("Create battle");
  await p.setViewportSize({ width: 960, height: 640 });
  await snap("small");
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.click("#edit-0");
  await p.selectOption("#pick-1", "4");
  assert(await p.isDisabled("#saveSquad"));
  await p.selectOption("#pick-4", "1");
  assert(await p.isEnabled("#saveSquad"));
  await snap("Squad");
  await p.click("#saveSquad");
  await p.click("#edit-1");
  await p.click('[data-set="3"]');
  await p.click("#saveSquad");
  await p.click("#confirm");
  await p.waitForSelector(".tag", { timeout: 22000 });
  const { game: g } = await state();
  assert.equal(g.scene, 9);
  assert.equal(g.tier, 6);
  assert.equal(g.mission, 2);
  assert.equal(g.rounds, 11);
  assert.equal(g.weather.kind, "fog");
  assert.equal(g.units[0].shield, 2);
  assert.equal(g.units[4].max, 6);
  assert.equal(g.units[1].role, "Engineer");
  assert.equal(g.units[6].role, "Medic");
  assert(await p.isVisible("#model .defense"));
  await snap("Defenses");
  await p.reload();
  await p.waitForSelector(".tag", { timeout: 22000 });
  await p.click("#restart");
  assert.equal(await p.locator("#environment").inputValue(), "9");
  await p.selectOption("#tier", "0");
  await p.selectOption("#mission", "0");
  await p.selectOption("#environment", "0");
  await p.selectOption("#cmd-mode", "hotseat");
  await p.selectOption("#length", "custom");
  for (const invalid of ["", "0", "2.4", "100"]) {
    await p.fill("#customRounds", invalid);
    assert(await p.isDisabled("#confirm"));
  }
  await p.fill("#customRounds", "1");
  await p.click("#confirm");
  await p.waitForSelector('#score div:text-matches("1 / 1")');
  const end = async () => {
    await Promise.all([
      p.waitForResponse(
        (r) => r.url().endsWith("/table") && r.request().method() === "POST",
      ),
      p.click("#end"),
    ]);
  };
  await end();
  await end();
  await p.waitForSelector('#score div:text-matches("Sudden Death 1","i")');
  assert.equal((await state()).game.winner, null);
  await snap("Sudden Death");
  await p.click("#restart");
  assert.equal(await p.inputValue("#length"), "custom");
  await p.uncheck("#sudden");
  await p.click("#confirm");
  await p.waitForSelector('#score div:text-matches("1 / 1")');
  await end();
  await end();
  await p.waitForSelector('article h2:text("Stalemate")');
  await p.click("#close");
  await p.click("#restart");
  await p.selectOption("#length", "annihilation");
  assert(await p.isHidden("#sudden"));
  assert(await p.isHidden("#mission"));
  await p.click("#confirm");
  await p.waitForSelector('#missionName:text("Annihilation")');
  assert.equal(await p.locator(".objective").count(), 0);
  assert.equal((await state()).game.rounds, 0);
  await end();
  await end();
  assert.deepEqual((await state()).game.score, [0, 0]);
  await snap("Annihilation");
  assert.deepEqual(errors, []);
  console.log(
    "Launcher, roster, travel scaling, presets, custom validation, sudden death, draw and annihilation passed",
  );
} finally {
  await browser?.close();
  server.kill();
}
