import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage();
  await page.addScriptTag({
    content: fs
      .readFileSync("src/client/radio.js", "utf8")
      .replace("export function receiver", "function receiver"),
  });
  const clips = Object.fromEntries(
    fs
      .readdirSync("effects")
      .filter((n) => n.startsWith("radio-") && n.endsWith(".mp3"))
      .map((n) => [
        n.slice(0, -4),
        fs.readFileSync("effects/" + n).toString("base64"),
      ]),
  );
  const result = await page.evaluate(async (files) => {
    const sampleRate = 24000;
    const ctx = new OfflineAudioContext(1, sampleRate * 30, sampleRate);
    const buffers = new Map();
    for (const [name, base64] of Object.entries(files)) {
      const buf = await ctx.decodeAudioData(
        Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer,
      );
      buffers.set(name, buf);
    }
    const events = [],
      stopEvents = [];
    let time = 0;
    const delayed = new Map();
    let id = 0;
    window.setTimeout = (fn, ms) => {
      delayed.set(++id, { fn, at: time + ms / 1000 });
      return id;
    };
    window.clearTimeout = (i) => delayed.delete(i);
    function advance(to) {
      while (true) {
        const next = [...delayed].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > to) break;
        delayed.delete(next[0]);
        time = next[1].at;
        next[1].fn();
      }
      time = to;
    }
    // Advance the receiver clock while scheduling real nodes for offline rendering.
    const fake = {
      get currentTime() {
        return time;
      },
      createGain: () => ctx.createGain(),
      createBiquadFilter: () => ctx.createBiquadFilter(),
      createBufferSource() {
        const n = ctx.createBufferSource(),
          start = n.start.bind(n),
          stop = n.stop.bind(n);
        n.start = (at, offset, len) => {
          const key = [...buffers].find(([, b]) => n.buffer === b)[0];
          events.push({ key, at, len });
          start(at, offset, len);
        };
        n.stop = () => {
          stopEvents.push(time);
          stop(time);
        };
        return n;
      },
    };
    const Radio = ctx.createGain(),
      Ambience = ctx.createGain();
    Radio.gain.value = 0.6 * 0.72;
    Ambience.gain.value = 0.65 * 0.72;
    Radio.connect(ctx.destination);
    Ambience.connect(ctx.destination);
    const rx = receiver(fake, buffers, { Radio, Ambience });
    let g = {
      round: 1,
      control: [-1, -1, -1],
      winner: null,
      turn: 0,
      log: ["deploy"],
    };
    rx.update(null, g);
    function change(at, patch) {
      advance(at);
      const prev = g;
      g = { ...g, log: ["order", "deploy"], ...patch };
      rx.update(prev, g);
    }
    change(2, { control: [0, -1, -1] });
    change(3, { control: [0, 0, -1] });
    change(9, { turn: 1 });
    change(11, { control: [0, 0, 1] });
    change(19, { turn: 0, round: 2 });
    change(20, { control: [0, -1, 1] });
    advance(26);
    rx.stop();
    if (delayed.size) throw Error("Mute left a timer running");
    rx.update(null, g);
    change(27, { control: [0, 0, 1] });
    change(29, { winner: 0 });
    const remaining = delayed.size;
    const samples = (await ctx.startRendering()).getChannelData(0);
    const pcm = Int16Array.from(samples, (x) => Math.round(x * 32767));
    let peak = 0,
      str = "";
    for (const v of samples) peak = Math.max(peak, Math.abs(v));
    const bytes = new Uint8Array(pcm.buffer);
    for (let i = 0; i < bytes.length; i += 16000)
      str += String.fromCharCode(...bytes.subarray(i, i + 16000));
    return {
      events,
      remaining,
      stops: stopEvents.length,
      peak,
      audio: btoa(str),
    };
  }, clips);
  const keys = result.events.map((e) =>
    e.key.replace(/^radio-/, "").replace(/\d$/, ""),
  );
  assert.equal(result.remaining, 0);
  assert.equal(result.stops, result.events.length);
  assert.deepEqual(
    keys.filter((k) => k !== "traffic"),
    [
      "key",
      "human-order",
      "key",
      "key",
      "human-held",
      "key",
      "key",
      "ork-order",
      "key",
      "key",
      "ork-held",
      "key",
      "intercept",
    ],
  );
  assert.equal(keys.filter((k) => k === "traffic").length, 3);
  assert(result.peak > 0.02 && result.peak < 0.95);
  const pcm = Buffer.from(result.audio, "base64"),
    h = Buffer.alloc(44);
  h.write("RIFF");
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(24000, 24);
  h.writeUInt32LE(48000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync("work/radio-preview.wav", Buffer.concat([h, pcm]));
  console.log(keys, result.peak);
} finally {
  await browser.close();
}
