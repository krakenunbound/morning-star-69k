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
  await page.goto(url);
  await page.waitForSelector(".tag");
  const shot = async (n) => {
    await page.waitForTimeout(520);
    await page.screenshot({ path: "work/" + n + ".jpg" });
  };
  async function weather(sky, level = "2") {
    await page.click("#conditions");
    await page.selectOption("#sky", sky);
    if (!["clear", "auto"].includes(sky))
      await page.selectOption("#level", level);
    await page.click("#confirm");
    await page.waitForFunction(
      (s) =>
        document
          .querySelector("#conditions")
          .innerText.toLowerCase()
          .includes(s),
      sky,
    );
  }
  await weather("clear");
  await page.waitForTimeout(8050);
  await shot("forge");
  await page.click('[data-id="8"]');
  await page.click("#focus");
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 640);
  await page.waitForTimeout(450);
  await shot("armor91");
  await page.click("#home");
  await page.mouse.move(700, 510);
  await page.mouse.wheel(0, -770);
  await shot("scale91");
  await page.click("#home");
  await page.mouse.move(393, 396);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(710, 485, { steps: 8 });
  await page.mouse.up({ button: "right" });
  await page.waitForTimeout(480);
  await page.mouse.wheel(0, -2150);
  await shot("closefire");
  await page.click("#home");
  await page.evaluate(() =>
    window.addEventListener("thunder", () => (window.strike = true)),
  );
  await weather("storm", "3");
  await shot("onset");
  await page.waitForFunction(() => window.strike, null, { timeout: 6000 });
  await page.screenshot({ path: "work/strike.jpg" });
  await page.waitForTimeout(4100);
  await shot("storm");
  await page.mouse.move(750, 560);
  await page.mouse.down();
  await page.mouse.move(826, 475, { steps: 7 });
  await page.mouse.up();
  await page.mouse.wheel(0, 1650);
  await page.waitForTimeout(750);
  await shot("wide91");
  await page.click("#home");
  await weather("fog", "2");
  await page.waitForTimeout(8050);
  await shot("fog");
  for (const [i, sky] of [
    [1, "clear"],
    [2, "snow"],
  ]) {
    await page.click("#restart");
    await page.selectOption("#environment", String(i));
    await page.selectOption("#sky", sky);
    if (sky === "snow") await page.selectOption("#level", "3");
    await Promise.all([page.waitForEvent("load"), page.click("#confirm")]);
    await page.waitForSelector(".tag");
    console.log(await page.locator("aside h1").innerText());
    await shot("scene" + i);
    await weather(i === 1 ? "smoke" : "rain", "3");
    await page.waitForTimeout(3900);
    await shot("weather" + i);
  }
  assert.deepEqual(errors, []);
  console.log("Maps, weather and WebGL passed");
} finally {
  await browser?.close();
  server.kill();
}
