import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
const server = spawn(
  process.argv[2] || "target/debug/morning-star-69k.exe",
  ["--server"],
  { windowsHide: true },
);
let browser;
try {
  const host = (await once(server.stdout, "data"))[0]
    .toString()
    .trim()
    .split(/\s+/)[1];
  const res = await fetch(new URL("/table", host), {
    headers: { "X-Table": new URL(host).hash.slice(1) },
  });
  assert.equal((await res.json()).phase, "setup");
  browser = await chromium.launch({
    channel: "msedge",
    args: ["--enable-unsafe-swiftshader"],
  });
  const a = await browser.newPage(),
    b = await browser.newPage();
  const errors = [];
  for (const p of [a, b]) {
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.setDefaultTimeout(16000);
  }
  await a.goto(host);
  await a.click("#hostMode");
  await a.selectOption(
    "#connection",
    process.argv.includes("--internet") ? "internet" : "lan",
  );
  await a.click("#confirm");
  await a.waitForSelector("#invite, #launchError:not(:empty)", {
    timeout: 35000,
  });
  assert.equal(await a.innerText("#launchError"), "");
  if (process.argv.includes("--internet")) assert(await a.isDisabled("#copy"));
  await a.waitForFunction(
    () => document.querySelector("#invite")?.value?.includes("/#"),
    null,
    { timeout: 36000 },
  );
  assert(await a.isEnabled("#copy"));
  const invite = await a.inputValue("#invite");
  assert.notEqual(new URL(invite).hash, new URL(host).hash);
  assert.equal(
    new URL(invite).protocol,
    process.argv.includes("--internet") ? "https:" : "http:",
  );
  if (process.argv.includes("--internet")) {
    b.setDefaultTimeout(50000);
    a.setDefaultTimeout(50000);
    let available = false;
    for (let i = 0; i < 12 && !available; i++) {
      try {
        const r = await b.request.get(new URL("/table", invite).href, {
          timeout: 5000,
        });
        available = r.status() === 403;
        if (!available && i % 5 === 0)
          console.log(
            "Guest route status",
            r.status(),
            (await r.text()).match(/error code: [0-9]+/i)?.[0],
          );
      } catch (e) {
        if (i % 5 === 0)
          console.log(
            "Guest route",
            String(e)
              .split("\n")[0]
              .replace(/[^ ]*trycloudflare[^ ]*/gi, "[host]"),
          );
      }
      if (!available) await b.waitForTimeout(1300);
    }
    assert(available, "Could not reach the temporary guest listener");
    const unauth = await b.request.get(new URL("/scenes/0.jpg", invite).href);
    assert.equal(unauth.status(), 403);
    console.log(
      "Internet listener reachable. Private assets require a full invitation.",
    );
  }
  await b.goto(invite).catch(() => {
    throw Error("Unable to open the guest invitation");
  });
  await b.waitForSelector("#clock");
  assert.match(await b.textContent(".lobbyLength"), /10 rounds.*Sudden Death/);
  assert.equal(await b.innerText("#confirm"), "JOIN LOBBY");
  await a.click("#confirm");
  await b.waitForSelector('.t0 b:text("Ready")');
  await b.click("#confirm");
  await a.waitForSelector('.t1 b:text("Choosing")');
  await b.selectOption("#pick-1", "3");
  assert(await b.isDisabled("#confirm"));
  await b.selectOption("#pick-4", "1");
  assert(await b.isEnabled("#confirm"));
  await b.waitForTimeout(350);
  await b.screenshot({ path: "work/lobby.jpg", quality: 92 });
  if (process.argv.includes("--timeout")) {
    await a.waitForFunction(
      () =>
        document
          .querySelector("#reason")
          ?.textContent.includes("win by forfeit"),
      null,
      { timeout: 68000 },
    );
    await b.waitForFunction(() =>
      document.querySelector("#reason")?.textContent.includes("You forfeited"),
    );
    await b.reload();
    await b.waitForFunction(() =>
      document.querySelector("#reason")?.textContent.includes("You forfeited"),
    );
    await a.click("#cancelRoom");
    await a.waitForSelector("#environment");
    console.log("Real 60 second forfeit, refresh and return to setup passed");
  } else {
    await b.click("#confirm");
    await Promise.all([a.waitForSelector(".tag"), b.waitForSelector(".tag")]);
    assert(await b.locator("#end").isDisabled());
    await a.click("#conditions");
    await a.selectOption("#sky", "rain");
    await a.selectOption("#level", "3");
    await a.click("#confirm");
    await b
      .locator("#conditions")
      .filter({ hasText: /heavy rain/i })
      .waitFor();
    await b.click("#conditions");
    assert(await b.locator("#sky").isDisabled());
    await b.click("#close");
    await a.click("#end");
    await b.waitForSelector("#end:enabled");
    await b.click("[data-order=blast]");
    await b.locator(".tag").first().click();
    await a.waitForSelector('#log span:text-matches("Klaw")');
    await b.click("#end");
    await a.waitForSelector("#end:enabled");
    assert((await a.locator("#score").innerText()).includes("2 / 10"));
    await a.click("#restart");
    await a.selectOption("#collection", "2");
    await a.selectOption("#length", "skirmish");
    await a.uncheck("#sudden");
    await a.click("#confirm");
    await Promise.all([
      a.waitForSelector("#clock"),
      b.waitForSelector("#clock"),
    ]);
    assert.match(await b.textContent(".lobbyLength"), /5 rounds.*draws/);
    await b.waitForFunction(
      () => document.querySelector("#confirm")?.textContent === "Accept rematch",
    );
    await b.click("#confirm");
    await b.waitForFunction(
      () => document.querySelector("#confirm")?.textContent === "Ready",
    );
    await a.click("#confirm");
    await Promise.all([
      ...[a, b].map((page) =>
        page.waitForResponse(
          (r) => r.url().endsWith("/human_walker.glb") && r.ok(),
        ),
      ),
      b.click("#confirm"),
    ]);
    await Promise.all([a.waitForSelector(".tag"), b.waitForSelector(".tag")]);
    await a.click("#link");
    await a.click("#stopHosting");
    await a.waitForSelector("#environment");
    assert.deepEqual(errors, []);
    console.log(
      "Two browser seats, lobby, budgets, weather, turns, guest attack, rematch and stop hosting passed",
    );
  }
} finally {
  await browser?.close();
  server.kill();
}
