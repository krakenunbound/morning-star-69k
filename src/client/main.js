import { setupDuration, durationForm, describeDuration } from "./duration";
import {
  armySetup,
  invitation,
  waitRoom,
  launchFrame,
  backdrop,
} from "./lobby";
import { packForm, packChoice, teamNames } from "./packs";
import { collections } from "./miniatures";
import { shelter } from "./field";
import { command, setup, setupControls, saveControls } from "./command";
import { maps, mapNotes, skies, levels } from "./weather";
import { battleAudio } from "./audio";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import { battlefield } from "./scene";
import {
  createIcons,
  CloudSun,
  Radio,
  SlidersHorizontal,
  VolumeX,
  Volume2,
  CircleHelp,
  RotateCcw,
  House,
  Map,
  Scan,
  Hexagon,
  Tags,
  ScrollText,
  ChevronsRight,
  Move,
  Crosshair,
  Bomb,
  Shield,
  Swords,
} from "lucide";
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    ),
  icons = () =>
    createIcons({
      icons: {
        CloudSun,
        Radio,
        SlidersHorizontal,
        VolumeX,
        Volume2,
        CircleHelp,
        RotateCcw,
        House,
        Map,
        Scan,
        Hexagon,
        Tags,
        ScrollText,
        ChevronsRight,
        Move,
        Crosshair,
        Bomb,
        Shield,
        Swords,
      },
    });
let options,
  view,
  g,
  host,
  shared,
  invite,
  id = 0,
  mode = "",
  labels = true,
  busy = false,
  timer;
const missions = [
  "Score 1 VP per relay controlled at each round end. Highest score wins.",
  "Hold a flag at two consecutive round ends to raise it. Score 2 VP then and each round you keep it. A tie or a lost flag breaks the streak.",
  "Defend your HQ and attack the other. At round end score 1 VP for the uplink and 2 for the enemy HQ, rising to 4 on consecutive holds. Your own HQ awards no points.",
];
const missionNames = ["Relay control", "Raise the standard", "Siegebreak"];
const names = ["Space Marines", "Orks"],
  key = location.hash.slice(1);
// Keep a claimed seat on refresh, including browsers served over private HTTP.
const seatKey = "seat." + key;
let player = localStorage.getItem(seatKey);
if (!player) {
  player = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  localStorage.setItem(seatKey, player);
}
const active = () =>
  g.winner === null &&
  (shared ? host === (g.turn === 0) : !command.cpu(g.turn));
function toast(message) {
  clearTimeout(timer);
  $("#toast").textContent = message;
  timer = setTimeout(() => ($("#toast").textContent = ""), 3300);
}
function modal(title, body) {
  $("article").innerHTML =
    "<small>MORNING STAR 69K &nbsp; / &nbsp; " +
    esc(maps[g?.scene ?? 0]) +
    "</small><h2>" +
    esc(title) +
    "</h2>" +
    body;
  $("dialog").showModal();
}
const audioUpdate = battleAudio($("#audio"), icons, toast, modal, key);
async function api(order) {
  let res = await fetch("/table", {
    method: order ? "POST" : "GET",
    headers: { "X-Table": key, "X-Player": player },
    signal: AbortSignal.timeout(order?.internet ? 35000 : 12000),
    body: order && JSON.stringify(order),
  });
  if (!res.ok) throw Error(await res.text());
  return res.json();
}
function receive(data) {
  if (data.phase !== "battle") {
    location.reload();
    return;
  }
  const prev = g;
  if (
    prev &&
    ((prev.rounds === 0) !== (data.game.rounds === 0) ||
      prev.tier !== data.game.tier ||
      prev.scene !== data.game.scene ||
      prev.layout !== data.game.layout ||
      prev.mission !== data.game.mission ||
      prev.factions.join() !== data.game.factions.join() ||
      prev.collection !== data.game.collection)
  ) {
    location.reload();
    return;
  }
  ({ game: g, host, shared, invite } = data);
  names.splice(0, 2, ...teamNames(g));
  g.formats = data.formats.map(([name, size]) => [
    name,
    size.map((x) => Math.round(x * 10) / 10),
  ]);
  g.sight = data.sight;
  g.destinations = data.destinations;
  if (!prev || JSON.stringify(prev.weather) !== JSON.stringify(g.weather)) {
    view.weather(g.weather);
    window.dispatchEvent(
      new CustomEvent("weather-change", { detail: g.weather }),
    );
    const w = g.weather;
    $("#conditions span").textContent =
      (w.auto ? "Auto · " : "") +
      (w.kind === "clear" ? "Clear" : levels[w.level] + " " + w.kind);
    $("#conditions").title = "Weather options";
    $("aside h1").textContent = maps[g.scene];
    document.title = "Morning Star 69K • " + maps[g.scene];
  }
  if (data.offline)
    toast("Internet link closed. End hosting from the radio menu.");
  if (prev && prev.rev === g.rev) return;
  if (prev && g.log.length === 1) $("dialog").close();
  if (!prev || prev.turn !== g.turn || !g.units[id].hp || g.log.length === 1) {
    id = g.units.findIndex((u) => u.team === g.turn && u.hp > 0);
    if (id < 0) id = g.units.findIndex((u) => u.hp > 0);
  }
  if (prev && !shared && command.cpu(g.turn) && prev.turn === g.turn) {
    const actor = g.units.findIndex(
      (u, i) =>
        u.team === g.turn &&
        u.hp &&
        ((u.fired && !prev.units[i].fired) ||
          (u.moved && !prev.units[i].moved)),
    );
    if (actor >= 0) id = actor;
  }
  mode = "";
  if (g.shot) toast(g.log[0]);
  if (prev && g.rounds && prev.round === g.rounds && g.round > g.rounds)
    toast("Sudden Death · Lead at the end of a full round to win");
  audioUpdate(
    prev,
    g,
    shared ? (host ? 0 : 1) : command.mode === "solo" ? command.army : g.winner,
    data.tracks,
  );
  render();
  if (g.winner !== null) {
    const elimination =
      !g.units.some((u) => u.team === 0 && u.hp) ||
      !g.units.some((u) => u.team === 1 && u.hp);
    const result = elimination
      ? "Opposing force eliminated."
      : g.winner === -1
        ? "Scores tied at the round limit. Sudden Death was off."
        : g.round > g.rounds
          ? "Victory in Sudden Death."
          : "Victory on points.";
    modal(
      g.winner === -1 ? "Stalemate" : names[g.winner] + " win",
      (g.rounds
        ? `<p>${names[0]} ${g.score[0]} VP &nbsp; / &nbsp; ${names[1]} ${g.score[1]} VP</p>`
        : "") + `<p>Round ${g.round} · ${result}</p>`,
    );
  }
}
async function order(action, params = {}) {
  if (busy) return false;
  busy = true;
  try {
    const data = await api({ rev: g.rev, unit: id, action, ...params });
    if (!data.game || data.game.rev >= g.rev) receive(data);
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  } finally {
    busy = false;
  }
}
function pick(i, p) {
  if (!active()) {
    if (i >= 0 && g.units[i].hp) {
      id = i;
      mode = "";
      render();
      return;
    }
    return toast("Waiting for the other commander");
  }
  if (i < 0) {
    if (mode === "move") order("move", { p });
    else {
      mode = "";
      render();
    }
    return;
  }
  if (g.units[i].team === g.turn) {
    id = i;
    mode = "";
    render();
    return;
  }
  if (mode === "fire" || mode === "blast") order(mode, { target: i });
  else toast("Choose Fire or Blast, then select an enemy");
}
function defenses(u) {
  if (!u.max_shield && !u.max_armor) return "";
  return (
    '<div class="defense">' +
    [
      ["shield", "max_shield", "SH"],
      ["armor", "max_armor", "AR"],
      ["hp", "max", "HP"],
    ]
      .map(([field, max, label]) =>
        u[max]
          ? '<span class="' +
            field +
            '" title="' +
            field +
            " " +
            u[field] +
            "/" +
            u[max] +
            '">' +
            label +
            " " +
            "●".repeat(u[field]) +
            "○".repeat(u[max] - u[field]) +
            "</span>"
          : "",
      )
      .join("") +
    "</div>"
  );
}
function render() {
  let u = g.units[id],
    t = g.turn;
  const unlimited = g.rounds === 0,
    overtime = !unlimited && g.round > g.rounds;
  const tally = (team) =>
    unlimited
      ? g.units.filter((u) => u.team === team && u.hp).length + " left"
      : String(g.score[team]).padStart(2, "0");
  const clock = unlimited
    ? "Round " + g.round
    : overtime
      ? "Sudden Death " + (g.round - g.rounds)
      : "Round " + g.round + " / " + g.rounds;
  $("#score").innerHTML =
    `<b class="t0">${esc(g.factions[0] ? names[0] : "Marines")} &nbsp; ${tally(0)}</b><div>${esc(clock)}<small class="t${t}">${g.winner !== null ? "Complete" : esc(names[t]) + " turn"}</small></div><b class="t1">${tally(1)} &nbsp; ${esc(names[1])}</b>`;
  $("#score").title = describeDuration(g, options.allowances);
  $("#network").textContent = shared
    ? "1v1"
    : command.mode === "watch"
      ? "Spectate"
      : command.mode === "solo"
        ? command.army
          ? names[1]
          : g.factions[0]
            ? names[0]
            : "Marines"
        : "Hotseat";
  $("#link").title = shared ? "Hosted battle" : "Battle mode and commanders";
  const watch = !shared && command.mode === "watch";
  $("#pause").hidden = !watch || g.winner !== null;
  $("#pause").textContent = command.paused ? "Resume" : "Pause";
  $("#restart").hidden = !host;
  $("#relays").hidden = unlimited;
  $("#relays").title = missions[g.mission];
  $("#relays").innerHTML = g.control
    .map((n, i) => {
      const mark = g.mission === 2 ? ["HQ 1", "Link", "HQ 2"][i] : "ABC"[i];
      const held = g.hold[i];
      const progress =
        !g.mission || (g.mission === 2 && i === 1)
          ? ""
          : '<i class="t' +
            (held === 0 ? -1 : +(held > 0)) +
            '" style="width:' +
            50 * Math.abs(held) +
            '%"></i>';
      return '<b class="t' + n + '">' + mark + progress + "</b>";
    })
    .join("");
  $("aside h1").title = unlimited ? $("#score").title : missions[g.mission];
  $("#missionName").textContent = unlimited
    ? "Annihilation"
    : missionNames[g.mission];
  $("aside .muted").textContent = unlimited
    ? "Eliminate the enemy"
    : overtime
      ? "Lead at round end to win"
      : [
          "Secure the three relays",
          "Hold flags for two rounds",
          "Take the enemy HQ",
        ][g.mission];
  $("aside > small").textContent =
    "OPERATION  /  " + String(g.scene + 1).padStart(2, "0");
  $("#force").innerHTML =
    '<small class="t' +
    t +
    '">' +
    esc(names[t]) +
    "</small>" +
    g.units
      .map((v, i) =>
        v.team === t
          ? '<button data-id="' +
            i +
            '" class="' +
            (i === id ? "chosen " : "") +
            "t" +
            t +
            '" ' +
            (!v.hp ? "disabled" : "") +
            ' title="' +
            esc(v.role) +
            " · " +
            esc(v.weapon) +
            '"><i data-lucide="' +
            (t ? "swords" : "shield") +
            '"></i><span>' +
            esc(v.name) +
            "<em>" +
            esc(v.role) +
            "</em>" +
            "</span><small>" +
            (v.hp
              ? (v.shield + v.armor
                  ? '<span class="guard" title="Shields and armor">' +
                    (v.shield + v.armor) +
                    " ◆</span> "
                  : "") +
                v.hp +
                " HP"
              : "OUT") +
            "</small><b>" +
            (v.moved ? "○" : "●") +
            (v.fired ? "○" : "●") +
            "</b></button>"
          : "",
      )
      .join("");
  document
    .querySelectorAll("[data-id]")
    .forEach((el) => (el.onclick = () => pick(+el.dataset.id)));
  $("#model").innerHTML =
    '<small class="t' +
    u.team +
    '">' +
    esc(u.role) +
    " · " +
    esc(u.weapon) +
    (shelter(g, u, u.p) ? " · COVER" : "") +
    "</small><strong>" +
    esc(u.name) +
    "</strong>" +
    defenses(u) +
    "<div>" +
    u.hp +
    "/" +
    u.max +
    " HP &nbsp; " +
    u.speed +
    "″ MOVE &nbsp; " +
    u.range +
    "″ RNG</div><div class=stats>" +
    u.dice +
    "D6 · " +
    u.hit +
    "+ " +
    ({
      Assault: " · +2 dice within 8″",
      Commander: " · 2 control",
      Raider: " · 2 control",
      Marshal: " · 3 control",
      Bulwark: " · Blocks 1 direct hit",
      Flamer: " · Ignores cover",
      Sharpshooter: " · +1 die before moving",
      Sapper: " · +2 dice vs armor",
      Duelist: " · Melee",
      Medic: " · +1 allied infantry HP",
      Engineer: " · +1 allied shield",
      Signals: " · +2″ allied range",
      Armor: " · " + (2 * u.radius).toFixed(1) + "″ footprint",
    }[u.role] ?? "") +
    "</div>";
  $("#orders").innerHTML = [
    ["move", "move", u.moved, "Move (M)"],
    ["fire", "crosshair", u.fired, "Fire (Q)"],
    ["blast", "bomb", !g.blast[t] || u.fired, "Blast (B)"],
  ]
    .map(
      ([a, icon, used, tip]) =>
        '<button data-order="' +
        a +
        '" title="' +
        tip +
        '" class="' +
        (a === mode ? "chosen" : "") +
        '" ' +
        (!active() || used ? "disabled" : "") +
        '><i data-lucide="' +
        icon +
        '"></i>' +
        a +
        "</button>",
    )
    .join("");
  document.querySelectorAll("[data-order]").forEach(
    (el) =>
      (el.onclick = () => {
        mode = el.dataset.order === mode ? "" : el.dataset.order;
        render();
      }),
  );
  $("#log span").textContent = g.log[0];
  $("#end").disabled = !active();
  $("#hint").innerHTML = mode
    ? '<span id="distance"></span> &nbsp; ' +
      (mode === "move"
        ? "Choose a cyan hex"
        : mode === "fire"
          ? "Select an enemy"
          : "Select enemy · 4″ splash hits allies too") +
      " &nbsp; / &nbsp; Esc cancels"
    : !active()
      ? g.winner === null
        ? !shared && command.cpu(t)
          ? command.paused
            ? "Paused"
            : names[t] + " · " + command.label(t) + " CPU"
          : "Waiting for " + names[t]
        : "Battle complete"
      : "WASD / Arrows pan &nbsp; · &nbsp; Drag orbit &nbsp; · &nbsp; Scroll zoom";
  icons();
  view.update(g, id, mode, labels);
}
$("#help").onclick = () =>
  modal(
    "Field guide",
    `<p><strong>${g.rounds ? missionNames[g.mission] : "Annihilation"}</strong></p><p>${describeDuration(g, options.allowances)}</p>${g.rounds ? `<p>${missions[g.mission]} Control requires a majority within 3″. Ties score nothing. The colored bars record consecutive holds at round end. Eliminating the opposing force wins immediately. Highest score wins after the last round. ${g.duration.sudden ? "If tied, keep playing full rounds until one side leads." : ""}</p>` : ""}
<h3>Squad and defenses</h3><p>Five models share 100 points. Choose a preset or trade vehicle strength for specialists. Shields absorb damage first, then armor, then health. Each filled pip absorbs one point. Support bonuses apply once when you deploy and last the battle. Select a model to inspect its defenses and ability.</p><h3>Issue orders</h3><p>Select a friendly miniature. Each can move once and attack once per turn in either order. The two roster dots show remaining movement and fire. End turn passes control and forfeits unused actions.</p>
<p>Move in a straight line clear of bases and structures. Your weapon profile shows dice and the minimum roll for one damage. Commanders count twice on relays. Marksmen hit on 3+, gunners and vehicles roll four dice, and assault troops roll five within 8″. Infantry in a crater cancel one direct hit. Steel traps stop vehicles. Cross the Amber Vault river on bridges. A solid structure across the centre line blocks the shot. Models do not block shots.</p>
<p>Blast replaces one attack per side per battle. On a hit it also deals one damage to every other model within 4″ of the target with a clear line, including allies.</p>
<p>New Battle offers five miniature sets. The appearance of a weapon or vehicle can vary by set. Use the unit panel for its combat profile.</p><h3>Camera</h3><p>Use WASD or Arrow keys (hold Shift to move faster) to move across the board. Drag to orbit, right drag to pan, scroll to zoom. F inspects the selected miniature. H resets the view. G toggles a 1″ hex grid and all moves snap to hex centers, even with the lines hidden. Tab or 1–5 selects units; M Move, Q Fire, B Blast, E End turn. Esc cancels an order.</p>
<p>Sound effects by ElevenLabs · elevenlabs.io. Use the speaker to mute all sound. Open the mixer for tracks and volume.</p><small>Original skirmish rules · Prototype 0.13.0</small>`,
  );
$("#link").onclick = () => {
  modal(
    shared ? "Hosted battle" : "Local table",
    shared && host && !invite
      ? '<p>The internet connection ended.</p><button id="stopHosting">End hosting and return to setup</button>'
      : invite
        ? '<p>You command the blue side. Your opponent commands orange. They can reopen their invitation in the same browser.</p><input readonly id="invite"><button id="copy">Copy invitation</button><button id="stopHosting">End hosting and return to setup</button>'
        : shared
          ? "<p>You command the orange side. The host controls the blue side.</p>"
          : setup() +
            '<p>Apply to the current battle. Open New Battle to redeploy. Choose Host 1v1 in New Battle to invite a friend.</p><button id="switch">Apply commanders</button>',
  );
  if (!shared) {
    setupControls();
    $("#switch").onclick = () => {
      saveControls();
      mode = "";
      render();
      $("dialog").close();
    };
  }
  if (shared && host) {
    if (invite) invitation(invite);
    $("#stopHosting").onclick = async () => {
      try {
        await api({ action: "closeRoom" });
        location.reload();
      } catch (e) {
        toast(e.message);
      }
    };
  }
};
$("#log").onclick = () =>
  modal("Battle history", g.log.map((m) => "<p>" + esc(m) + "</p>").join(""));
$("#close").onclick = () => $("dialog").close();
function weatherForm() {
  return (
    '<div class="weatherOptions"><label>Conditions<select id="sky"><option value="auto">Auto · random each round</option>' +
    skies
      .map(
        (kind) =>
          '<option value="' +
          kind +
          '">' +
          kind[0].toUpperCase() +
          kind.slice(1) +
          "</option>",
      )
      .join("") +
    '</select></label><label>Intensity<select id="level">' +
    levels
      .slice(1)
      .map((n, i) => '<option value="' + (i + 1) + '">' + n + "</option>")
      .join("") +
    "</select></label></div>"
  );
}
function weatherInit() {
  const sky = $("#sky"),
    level = $("#level");
  sky.value = g.weather.auto ? "auto" : g.weather.kind;
  level.value = g.weather.level;
  sky.onchange = () => {
    level.disabled = ["auto", "clear"].includes(sky.value) || !host;
  };
  sky.disabled = !host;
  sky.onchange();
}
function weatherChoice() {
  const sky = $("#sky").value;
  return {
    kind: sky === "auto" ? "clear" : sky,
    level: +$("#level").value,
    auto: sky === "auto",
  };
}
$("#conditions").onclick = () => {
  if (!g) return;
  modal(
    "Weather",
    weatherForm() +
      "<p>Auto rolls new conditions at the start of each round. Weather affects visibility on screen only. " +
      (host ? "Changes apply to both seats." : "The host sets the weather.") +
      '</p><label class="soft"><input type="checkbox" id="soft"> Reduce lightning flashes on this device</label>' +
      (host ? '<button id="confirm">Apply weather</button>' : ""),
  );
  weatherInit();
  const soft = $("#soft");
  soft.checked = localStorage.getItem("softLightning") === "true";
  soft.onchange = () => {
    localStorage.setItem("softLightning", soft.checked);
    window.dispatchEvent(
      new CustomEvent("soft-lightning-change", { detail: soft.checked }),
    );
  };
  if (host)
    $("#confirm").onclick = () => {
      const weather = weatherChoice();
      $("dialog").close();
      order("weather", { weather });
    };
};
$("#restart").onclick = () => openSetup(false);
function openSetup(first) {
  let hosting = shared || !!(first && options.preferHost);
  modal(
    "New battle",
    (shared
      ? ""
      : '<div class="launchTabs"><button id="localMode">Local play</button><button id="hostMode">Host 1v1</button></div>') +
      '<div class="deployment"><section><figure><img id="mapView" alt=""><figcaption></figcaption></figure>' +
      (shared
        ? ""
        : '<div id="localOptions">' +
          setup() +
          '</div><div id="hostOptions" hidden><label>Connection<select id="connection"><option value="internet">Internet · private link</option><option value="lan">Local network or VPN</option></select></label><label id="lanAddress" hidden>Private LAN or VPN address<input id="hostIP" placeholder="This PC’s IPv4 address"></label><p id="internetNote">Opens a temporary Cloudflare tunnel for the guest seat. Share the link only with your opponent. End hosting to close it.</p></div>') +
      packForm(g) +
      '<div class="squadButtons"><button id="edit-0" class="t0"></button><button id="edit-1" class="t1"></button></div>' +
      '<label>Miniatures<select id="collection">' +
      collections
        .map((name, i) => `<option value="${i}">${name}</option>`)
        .join("") +
      "</select></label>" +
      '</section><section><label>Environment<select id="environment">' +
      maps
        .map((m, i) => '<option value="' + i + '">' + m + "</option>")
        .join("") +
      '</select></label><small id="mapInfo"></small><div class="battle-options"><label>Approach<select id="layout"><option value="0">Front line</option><option value="1">Reverse flank</option><option value="2">Choke points</option></select></label><label>Battlefield format<select id="tier">' +
      g.formats
        .map(
          ([label, [w, h]], i) =>
            `<option value="${i}">${label} · ${w} × ${h}″</option>`,
        )
        .join("") +
      '</select></label></div><small id="area"></small><label>Mission<select id="mission"><option value="0">Relay control</option><option value="1">Raise the standard</option><option value="2">Siegebreak</option></select></label><small id="missionInfo"></small>' +
      weatherForm() +
      durationForm +
      '</section></div><div class="launchActions"><small id="brief"></small><span id="launchError" role="alert"></span><button id="confirm">Restart battle</button></div>',
  );
  weatherInit();
  setupControls();
  if (first) launchFrame("Create battle");
  const squads = armySetup(options, g);
  const choose = (network) => {
    hosting = network;
    if (!shared) {
      $("#localMode").setAttribute("aria-pressed", !hosting);
      $("#hostMode").setAttribute("aria-pressed", hosting);
      $("#localOptions").hidden = hosting;
      $("#hostOptions").hidden = !hosting;
    }
    $("#edit-1").hidden = $("#faction-1").closest("label").hidden = hosting;
    $("#brief").textContent = hosting
      ? "60s ready check · Blue hosts"
      : "5 models per side · 100 points each";
    $("#confirm").textContent = shared
      ? "Propose rematch"
      : hosting
        ? "Create lobby"
        : first
          ? "Start battle"
          : "Restart battle";
  };
  if (!shared) {
    $("#hostIP").value = options.ip ?? "";
    const connection = $("#connection");
    connection.value = options.preferHost ? "lan" : "internet";
    connection.onchange = () => {
      $("#lanAddress").hidden = connection.value !== "lan";
      $("#internetNote").hidden = connection.value === "lan";
    };
    connection.onchange();
    $("#hostMode").onclick = () => choose(true);
    $("#localMode").onclick = () => choose(false);
  }
  choose(hosting);
  $("#collection").value = g.collection;
  $("#environment").value = g.scene;
  $("#layout").value = g.layout;
  $("#mission").value = g.mission;
  $("#tier").value = String(g.tier);
  const duration = setupDuration(g, options, missions);
  $("#environment").onchange = () => {
    const n = +$("#environment").value;
    if (first) backdrop(n);
    $("#mapView").src = "/scenes/" + n + ".jpg";
    $("figure figcaption").textContent =
      String(n + 1).padStart(2, "0") + "   /   " + maps[n];
    $("#mapInfo").textContent = mapNotes[n];
  };
  $("#environment").onchange();
  $("#tier").onchange = () => {
    duration.refresh();
    const [w, h] = g.formats[+$("#tier").value][1];
    $("#area").textContent =
      `1″ hexes · ≈ ${Math.round((w * h) / Math.sqrt(0.75)).toLocaleString("en-US")} hexes by area · 10 models`;
  };
  $("#tier").onchange();
  $("#confirm").onclick = async () => {
    const scenario = {
      factions: packChoice(),
      squads: squads(),
      duration: duration.choice(),
      layout: +$("#layout").value,
      mission: +$("#mission").value,
      collection: +$("#collection").value,
      tier: Number($("#tier").value),
      scene: +$("#environment").value,
      weather: weatherChoice(),
    };
    const btn = $("#confirm");
    btn.disabled = true;
    try {
      if (!hosting) saveControls();
      if (!first && !hosting) {
        if (await order("reset", scenario)) {
          $("dialog").close();
          view.reset();
        } else {
          btn.disabled = false;
        }
        return;
      }
      const internet =
        hosting && !shared && $("#connection").value === "internet";
      if (internet) {
        btn.textContent = "Connecting…";
        $("#launchError").textContent = "";
        $("dialog").inert = true;
        $("dialog").oncancel = (e) => e.preventDefault();
      }
      const state = await api({
        internet,
        action: shared ? "rematch" : hosting ? "host" : "local",
        scenario,
        ip: $("#hostIP")?.value.trim(),
        rev: g.rev,
      });
      $("dialog").inert = false;
      if (!first) {
        location.reload();
        return;
      }
      await route(state);
    } catch (e) {
      $("dialog").inert = false;
      if (!first) $("dialog").oncancel = null;
      if ($("#launchError")) {
        $("#launchError").textContent = e.message;
        choose(hosting);
      } else $("#toast").textContent = e.message;
      btn.disabled = false;
    }
  };
}
$("#pause").onclick = () => {
  command.paused = !command.paused;
  render();
};
$("#end").onclick = () => order("end");
for (let a of ["home", "top", "focus"])
  $("#" + a).onclick = () => view?.[a === "home" ? "reset" : a]();
function setGrid(visible) {
  view.grid(visible);
  $("#grid").setAttribute("aria-pressed", String(visible));
  $("#grid").classList.toggle("chosen", visible);
  localStorage.setItem("hexGrid", String(visible));
}
$("#grid").onclick = () => {
  if (view) {
    const enabled = $("#grid").getAttribute("aria-pressed") !== "true";
    setGrid(enabled);
    toast(
      enabled ? "Hex grid · 1″ across flats" : "Grid hidden · snapping active",
    );
  }
};
$("#labels").onclick = () => {
  labels = !labels;
  render();
};
addEventListener("keydown", (e) => {
  if (!view || $("dialog").open || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (e.key === "Escape") {
    mode = "";
    render();
    return;
  }
  if (!e.repeat && k === "g") $("#grid").click();
  if (k === "f") view.focus();
  if (k === "h") view.reset();
  if (!g) return;
  if (e.key === "Tab") {
    const alive = g.units
      .map((u, i) => (u.team === g.turn && u.hp > 0 ? i : -1))
      .filter((i) => i >= 0);
    if (alive.length) {
      e.preventDefault();
      const pos = alive.indexOf(id);
      const next =
        alive[(pos + (e.shiftKey ? alive.length - 1 : 1)) % alive.length];
      id = next;
      mode = "";
      render();
    }
    return;
  }
  if (/^[1-5]$/.test(e.key) && !e.repeat) {
    const alive = g.units
      .map((u, i) => (u.team === g.turn ? i : -1))
      .filter((i) => i >= 0);
    const pickIdx = alive[Number(e.key) - 1];
    if (pickIdx !== undefined && g.units[pickIdx].hp > 0) {
      id = pickIdx;
      mode = "";
      render();
    }
    return;
  }
  if (!e.repeat && active()) {
    const orderKey = { m: "move", q: "fire", b: "blast" }[k];
    if (orderKey) {
      const btn = document.querySelector(`[data-order="${orderKey}"]`);
      if (btn && !btn.disabled) btn.click();
    } else if (k === "e" && !$("#end").disabled) {
      $("#end").click();
    }
  }
});
async function route(data) {
  options = data;
  host = data.host;
  shared = data.shared;
  if (data.phase === "setup") {
    g = data.scenario;
    g.formats = data.formats.map(([n, size]) => [
      n,
      size.map((x) => +x.toFixed(1)),
    ]);
    openSetup(true);
    return;
  }
  if (data.phase === "lobby") {
    waitRoom(data, api, modal, route, missionNames);
    return;
  }
  g = undefined;
  $("dialog").close();
  $("dialog").oncancel = null;
  $("#close").hidden = false;
  $("article").replaceChildren();
  $("#toast").textContent = "Deploying · " + maps[data.game.scene];
  document.body.classList.add("deploying");
  document.body.classList.remove("launching");
  view = await battlefield(data.game, pick);
  document.body.style.removeProperty("--terrain");
  document.body.classList.remove("deploying");
  $("#toast").textContent = "";
  receive(data);
  setGrid(localStorage.getItem("hexGrid") !== "false");
  setInterval(() => {
    if (
      !shared &&
      command.cpu(g.turn) &&
      !command.paused &&
      !$("dialog").open &&
      g.winner === null &&
      !busy
    )
      order("cpu", { difficulty: command.skill(g.turn) });
  }, 950);
  if (shared) {
    let polling = false;
    setInterval(async () => {
      if (busy || polling) return;
      polling = true;
      try {
        let data = await api();
        if (!data.game || data.game.rev >= g.rev) receive(data);
      } catch {
        toast("Host disconnected · retrying");
      } finally {
        polling = false;
      }
    }, 700);
  }
}
icons();
api()
  .then(route)
  .catch((e) => {
    $("#toast").textContent = e.message;
    console.error(e);
  });
