import { receiver } from "./radio";
import { packAsset } from "./packs";
// Offline, embedded assets. No requests to ElevenLabs at runtime.
const urls = import.meta.glob("/effects/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
});
export function battleAudio(button, refresh, notify, modal, key) {
  let ctx,
    master,
    radio,
    ambience,
    enabled = localStorage.getItem("battleAudio") !== "off",
    game,
    seat,
    bed,
    timer,
    first = true;
  const buffers = new Map(),
    live = new Map();
  const requested = new Set();
  function loadPackAudio() {
    if (!ctx || !game) return;
    for (const { packShot } of game.units) {
      if (!packShot || requested.has(packShot)) continue;
      requested.add(packShot);
      packAsset(packShot)
        .then((bytes) => ctx.decodeAudioData(bytes))
        .then((sound) => buffers.set(packShot, sound))
        .catch((e) => console.warn("Using default weapon sound", e));
    }
  }
  const channels = {
    Master: 72,
    Music: 23,
    Combat: 90,
    Voices: 80,
    Radio: 60,
    Ambience: 65,
    Interface: 58,
  };
  const buses = {};
  for (const name in channels) {
    const value = localStorage.getItem("volume." + name);
    if (value !== null && Number(value) >= 0 && Number(value) <= 100)
      channels[name] = Number(value);
  }
  const music = new Audio();
  let playlist = [],
    track = Number(localStorage.getItem("track")) || 0,
    paused = localStorage.getItem("paused") === "true",
    current = -1,
    requestId = 0;
  function playerLabel() {
    const toggle = document.querySelector("#playMusic");
    if (toggle) toggle.textContent = paused ? "Play" : "Pause";
  }
  async function soundtrack() {
    if (!enabled || paused || !playlist.length || !ctx) return;
    const ticket = ++requestId;
    try {
      if (current !== track) {
        const res = await fetch("/music/" + track, {
          headers: { "X-Table": key },
        });
        if (!res.ok) throw Error("Track unavailable");
        const data = await res.blob();
        if (ticket !== requestId) return;
        if (music.src) URL.revokeObjectURL(music.src);
        music.src = URL.createObjectURL(data);
        current = track;
      }
      if (enabled && !paused) await music.play();
    } catch (err) {
      if (ticket === requestId && enabled && !paused) {
        console.error(err);
        notify("Track unavailable");
        paused = true;
        playerLabel();
      }
    }
  }
  function choose(i) {
    if (!playlist.length) return;
    track = ((i % playlist.length) + playlist.length) % playlist.length;
    localStorage.setItem("track", track);
    const select = document.querySelector("#track");
    if (select) select.value = String(track);
    music.pause();
    soundtrack();
  }
  music.onended = () => choose(track + 1);
  document.querySelector("#mixer").onclick = () => {
    modal(
      "Audio mixer",
      '<small>Soundtrack</small><select aria-label="Soundtrack" id="track"></select><div class="transport"><button id="playMusic"></button><button id="nextMusic">Next track</button><button id="muteMix"></button></div>' +
        Object.entries(channels)
          .map(
            ([n, v]) =>
              '<label class="fader">' +
              n +
              '<input type="range" min="0" max="100" data-bus="' +
              n +
              '" value="' +
              v +
              '"><output>' +
              v +
              "%</output></label>",
          )
          .join("") +
        '<p class="mixNote">Radio adjusts squad calls and clicks. Ambience includes distant radio traffic. Settings are saved on this device.</p>',
    );
    const select = document.querySelector("#track");
    playlist.forEach((name, i) =>
      select.add(
        new Option(
          name
            .split("/")
            .pop()
            .replace(/\.mp3$/, ""),
          i,
        ),
      ),
    );
    select.value = String(track);
    select.onchange = () => {
      paused = false;
      localStorage.setItem("paused", false);
      choose(+select.value);
      playerLabel();
    };
    document.querySelector("#nextMusic").onclick = () => choose(track + 1);
    const mute = document.querySelector("#muteMix");
    mute.textContent = enabled ? "Mute all" : "Unmute";
    mute.onclick = () => {
      button.click();
      mute.textContent = enabled ? "Mute all" : "Unmute";
    };
    playerLabel();
    document.querySelector("#playMusic").onclick = () => {
      paused = !paused;
      localStorage.setItem("paused", paused);
      if (paused) music.pause();
      else if (!enabled) button.click();
      else soundtrack();
      playerLabel();
    };
    for (const slider of document.querySelectorAll("[data-bus]")) {
      slider.oninput = () => {
        const n = slider.dataset.bus;
        channels[n] = +slider.value;
        slider.nextElementSibling.textContent = slider.value + "%";
        localStorage.setItem("volume." + n, slider.value);
        if (buses[n])
          buses[n].gain.setTargetAtTime(
            channels[n] / 100,
            ctx.currentTime,
            0.015,
          );
      };
    }
  };

  function display() {
    button.title = enabled ? "Mute battle audio" : "Enable battle audio";
    button.setAttribute("aria-pressed", String(enabled));
    button.innerHTML =
      '<i data-lucide="' + (enabled ? "volume-2" : "volume-x") + '"></i>';
    refresh();
  }
  function play(
    key,
    level = 0.3,
    delay = 0,
    rate = 1,
    pan = 0,
    background = false,
  ) {
    if (!enabled || !ctx || ctx.state !== "running" || !buffers.has(key))
      return;
    const node = ctx.createBufferSource(),
      gain = ctx.createGain(),
      stereo = ctx.createStereoPanner();
    node.buffer = buffers.get(key);
    node.playbackRate.value = rate;
    gain.gain.value = level;
    stereo.pan.value = pan;
    if (key === "flyover") {
      stereo.pan.setValueAtTime(pan, ctx.currentTime);
      stereo.pan.linearRampToValueAtTime(0.94, ctx.currentTime + 7);
    }
    if (key === "battlefield") {
      node.loop = true;
      bed = node;
    }
    node
      .connect(gain)
      .connect(stereo)
      .connect(
        background
          ? ambience
          : [
                "marine-hurt",
                "marine-yell",
                "ork-hurt",
                "ork-roar",
                "charge",
              ].includes(key)
            ? buses.Voices
            : ["switch", "select", "turn"].includes(key)
              ? buses.Interface
              : buses.Combat,
      );
    live.set(node, key);
    node.onended = () => {
      live.delete(node);
      node.disconnect();
      gain.disconnect();
      stereo.disconnect();
    };
    node.start(ctx.currentTime + delay);
  }
  function stop(all = true, reset = false) {
    radio?.stop(reset);
    clearTimeout(timer);
    bed = null;
    for (const [node, key] of live)
      if (
        all ||
        [
          "battlefield",
          "flyover",
          "distant",
          "distant-burst",
          "artillery",
        ].includes(key)
      )
        node.stop();
  }
  function atmosphere() {
    if (
      !enabled ||
      !game ||
      game.winner !== null ||
      bed ||
      ctx?.state !== "running" ||
      !buffers.has("battlefield")
    )
      return;
    radio?.update(null, game);
    play("battlefield", 0.23, 0, 1, 0, true);
    let count = 0;
    function distant() {
      if (!bed) return;
      if (count++ % 5 === 0) play("flyover", 0.25, 0, 1, -0.94, true);
      else
        play(
          ["distant", "artillery", "distant-burst"][
            Math.floor(Math.random() * 3)
          ],
          0.17,
          0,
          0.89 + Math.random() * 0.24,
          Math.random() * 1.6 - 0.8,
          true,
        );
      timer = setTimeout(distant, 8000 + Math.random() * 8500);
    }
    timer = setTimeout(distant, 6500);
  }
  window.addEventListener("distant-blast", ({detail}) => {
    if (!bed || !enabled || game?.winner !== null) return;
    play("detonation", .27, .52, .59, detail, true);
    play("distant-burst", .16, .88, .83, detail, true);
  });
  // Filtered stereo rain and distant thunder follow the local ambience bus.
  let rainGain, weather;
  function rainLevel() {
    if (!rainGain) return;
    const wet = weather && ["storm", "rain"].includes(weather.kind);
    rainGain.gain.setTargetAtTime(
      wet && enabled && game?.winner === null ? 0.043 * weather.level : 0,
      ctx.currentTime,
      enabled && game?.winner === null ? 2.1 : 0.1,
    );
  }
  window.addEventListener("weather-change", (e) => {
    weather = e.detail;
    rainLevel();
  });
  window.addEventListener("thunder", () => {
    if (!enabled || game?.winner !== null) return;
    play("detonation", 0.42, 0.64, 0.54, -0.38, true);
    play("shockwave", 0.27, 1.26, 0.46, 0.43, true);
  });
  let loading;
  async function unlock() {
    if (!enabled) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      for (const name in channels) {
        const bus = (buses[name] =
          name === "Master" ? master : ctx.createGain());
        bus.gain.value = channels[name] / 100;
        if (bus !== master) bus.connect(master);
      }
      radio = receiver(ctx, buffers, buses);
      ctx.createMediaElementSource(music).connect(buses.Music);
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 6;
      master.connect(limiter).connect(ctx.destination);
      ambience = ctx.createBiquadFilter();
      ambience.type = "lowpass";
      ambience.frequency.value = 1700;
      ambience.connect(buses.Ambience);
      const buffer = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < samples.length; i++)
          samples[i] = Math.random() * 2 - 1;
      }
      const rain = ctx.createBufferSource(),
        low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 3600;
      rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rain.buffer = buffer;
      rain.loop = true;
      rain.connect(low).connect(rainGain).connect(buses.Ambience);
      rain.start();

      loading = Promise.all(
        Object.entries(urls).map(async ([path, url]) => {
          const res = await fetch(url);
          if (!res.ok) throw Error(path);
          const data = await ctx.decodeAudioData(await res.arrayBuffer());
          buffers.set(path.split("/").pop().slice(0, -4), data);
        }),
      ).catch((e) => {
        console.error(e);
        notify("Some effects could not load");
      });
    }
    loadPackAudio();
    if (ctx.state !== "running") await ctx.resume();
    rainLevel();
    if (music.paused) void soundtrack();
    await loading;
    if (!enabled) return;
    if (first && game) {
      first = false;
      if (game.rev === 0 || game.log.length === 1) play("deploy", 0.34);
    }
    atmosphere();
  }
  function gesture(e) {
    if (e.target.closest?.("#audio")) return;
    if (enabled && (!ctx || ctx.state !== "running" || first)) void unlock();
  }
  addEventListener("pointerdown", gesture);
  addEventListener("keydown", gesture);
  document.addEventListener(
    "click",
    (e) => {
      const target = e.target.closest("button,.tag");
      if (target && target !== button)
        play(target.matches(".tag,[data-id]") ? "select" : "switch", 0.21);
    },
    true,
  );
  button.onclick = async () => {
    enabled = !enabled;
    localStorage.setItem("battleAudio", enabled ? "on" : "off");
    display();
    if (!enabled) {
      stop();
      music.pause();
      if (ctx) await ctx.suspend();
      return;
    }
    await unlock();
    play("switch", 0.21);
  };
  display();
  return function update(prev, next, side, tracks) {
    playlist = tracks;
    if (track >= playlist.length) track = 0;
    game = next;
    if (!prev) loadPackAudio();
    rainLevel();
    seat = side;
    if (!prev) {
      if (ctx) void unlock();
      return;
    }
    if (next.log.length === 1) {
      stop(true, true);
      play("deploy", 0.36);
      atmosphere();
      return;
    }
    if (!enabled || !ctx) return;
    if (bed) radio.update(prev, next);
    const pan = (p) => Math.max(-0.7, Math.min(0.7, p[0] / 19));
    if (next.shot) {
      const [from, to, blast, dice] = next.shot;
      const shooter = next.units.find(
        (u) => u.p[0] === from[0] && u.p[1] === from[1],
      );
      const ork = shooter?.team === 1;
      const damaged=(v,i)=>["hp","shield","armor"].some(stat=>v[stat]<prev.units[i][stat]);
      const hit = next.units.some(damaged);
      play(
        buffers.has(shooter?.packShot)
          ? shooter.packShot
          : shooter?.mesh === "tank"
            ? "cannon"
            : ork
              ? shooter.mesh === "boss"
                ? "cannon"
                : "rifle"
              : shooter?.mesh === "rifle"
                ? "volley"
                : "plasma",
        0.52,
        0,
        0.96 + Math.random() * 0.08,
        pan(from),
      );
      if (blast) play(ork ? "shockwave" : "detonation", 0.53, 0.13, 1, pan(to));
      else if (hit) play("impact", 0.23, 0.115, 1, pan(to));
      else play("reload", 0.2, 0.18, 1, pan(from));
      const victim = next.units.find(
        (u, i) =>
          damaged(u,i) && u.p[0] === to[0] && u.p[1] === to[1],
      );
      if (victim)
        play(
          victim.mesh === "tank"
            ? victim.hp
              ? "impact"
              : "detonation"
            : victim.team
              ? victim.hp
                ? "ork-hurt"
                : "ork-roar"
              : victim.hp
                ? "marine-hurt"
                : "charge",
          0.35,
          0.22,
          victim.hp ? 1 : 0.87,
          pan(to),
        );
      if (blast)
        play(ork ? "ork-roar" : "marine-yell", 0.25, 0.04, 1, pan(from));
    } else if (next.turn !== prev.turn) play("turn", 0.3);
    else {
      const unit = next.units.find((u, i) =>
        u.p.some((x, j) => x !== prev.units[i].p[j]),
      );
      if (unit) {
        const clip =
          unit.mesh === "tank"
            ? "heavy-step"
            : unit.team
              ? "heavy-step"
              : "armor-step";
        play(clip, 0.31, 0, unit.mesh === "tank" ? 0.51 : 1, pan(unit.p));
        play(clip, 0.26, 0.235, 0.89, pan(unit.p));
      }
    }
    if (next.winner !== null) {
      stop(false);
      play(
        next.winner !== -1 && next.winner === seat ? "victory" : "defeat",
        0.46,
        next.shot ? 0.86 : 0.2,
      );
    }
  };
}
