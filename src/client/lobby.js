import { describeDuration } from "./duration";
import { packForm, teamNames } from "./packs";
import { maps, levels } from "./weather";
import { collections } from "./miniatures";
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
const zero = () => [0, 0, 0, 0, 0];
const slots = ["Leader", "Support", "Precision", "Close combat", "Vehicle"];
function cost(data, picks) {
  return picks.reduce((n, v, i) => n + data.choices[i][v][1], 0);
}
function builder(root, data, initial, update) {
  let picks = initial.slice();
  root.innerHTML = `<div class="points"><strong>Five models</strong><output></output></div>
    <div class="quick"><button data-set="0">Balanced</button><button data-set="1">Breach</button><button data-set="2">Overwatch</button><button data-set="3">Rescue</button></div>
    ${data.choices.map((opts, i) => `<div class="profile"><label>${slots[i]}<select id="pick-${i}">${opts.map(([name, price], n) => `<option value="${n}">${name} · ${price} pt</option>`).join("")}</select></label><span></span></div>`).join("")}`;
  function refresh() {
    const total = cost(data, picks),
      left = data.limit - total;
    const meter = root.querySelector("output");
    meter.textContent =
      left < 0 ? `${-left} over budget` : `${total} / ${data.limit} pts`;
    meter.classList.toggle("over", left < 0);
    root.querySelectorAll("select").forEach((sel, i) => {
      sel.value = picks[i];
      sel.closest(".profile").querySelector("span").textContent =
        data.choices[i][picks[i]][2];
      sel.onchange = () => {
        picks[i] = +sel.value;
        refresh();
      };
    });
    update(picks.slice(), left >= 0);
  }
  for (const btn of root.querySelectorAll("[data-set]"))
    btn.onclick = () => {
      picks = [zero(), [2, 1, 1, 2, 0], [1, 2, 2, 1, 2], [0, 3, 0, 0, 1]][
        btn.dataset.set
      ];
      refresh();
    };
  refresh();
}
export function armySetup(data, game) {
  const squads = game.squads.map((s) => s.slice());
  for (let i = 0; i < 2; i++) {
    const el = $("#faction-" + i),
      btn = $("#edit-" + i);
    function refresh() {
      btn.disabled = !!el.value;
      btn.textContent = el.value
        ? "Fixed roster · 100 pt"
        : "Edit squad · " + cost(data, squads[i]) + " pt";
    }
    el.onchange = refresh;
    btn.onclick = () => {
      const modal = $("#editor");
      modal.innerHTML = `<small>${i ? "ORANGE" : "BLUE"} / ${esc(el.selectedOptions[0].text)}</small><h2>Build squad</h2><section></section><div class="launchActions"><button id="discard">Cancel</button><button id="saveSquad">Save squad</button></div>`;
      let draft;
      builder(modal.querySelector("section"), data, squads[i], (s, ok) => {
        draft = s;
        $("#saveSquad").disabled = !ok;
      });
      $("#discard").onclick = () => modal.close();
      $("#saveSquad").onclick = () => {
        squads[i] = draft;
        refresh();
        modal.close();
      };
      modal.showModal();
    };
    refresh();
  }
  return () => squads.map((s, i) => ($("#faction-" + i).value ? zero() : s));
}

export function invitation(link) {
  const input = $("#invite"),
    btn = $("#copy");
  input.value = link;
  btn.onclick = async () => {
    input.select();
    let success = false;
    try {
      await navigator.clipboard.writeText(link);
      success = true;
    } catch {
      try {
        success = document.execCommand("copy");
      } catch {}
    }
    btn.textContent = success ? "Copied" : "Press Ctrl+C";
  };
}
export function backdrop(scene) {
  document.body.style.setProperty("--terrain", `url("/scenes/${scene}.jpg")`);
}
export function launchFrame(title) {
  document.title = "Morning Star 69K • " + title;
  document.body.classList.add("launching");
  $("#toast").textContent = "";
  $("#close").hidden = true;
  $("dialog").oncancel = (e) => e.preventDefault();
  $("article>small").outerHTML =
    `<div class="launchBrand"><img src="/morning-star.png" alt=""><strong>Morning Star <em>69K</em></strong></div>`;
  $("article>h2").textContent = title;
  $("dialog").scrollTop = 0;
}
export function waitRoom(initial, api, modal, enter, missionNames) {
  const side = initial.host ? 0 : 1,
    game = initial.scenario;
  let data = initial,
    picks = game.squads[side],
    legal = true,
    posting = false,
    closed = false,
    revision = 0;
  const [format, [w, h]] = initial.formats[game.tier];
  modal(
    "Battle lobby",
    `<div class="lobby"><section>
  <figure><img alt="" src="/scenes/${game.scene}.jpg"><figcaption>${maps[game.scene]}</figcaption></figure>
  <h3>${game.duration.mode === "annihilation" ? "Annihilation" : missionNames[game.mission]}</h3><p class="lobbyLength">${describeDuration(game, initial.allowances)}</p><p>${format} · ${+w.toFixed(1)} × ${+h.toFixed(1)}″ · ${["Front line", "Reverse flank", "Choke points"][game.layout]}<br>${collections[game.collection]} · ${game.weather.auto ? "Auto weather" : game.weather.kind === "clear" ? "Clear" : levels[game.weather.level] + " " + game.weather.kind}</p>
  <div class="seats"><div class="t0"></div><div class="t1"></div></div>
  <div class="clock"><strong id="clock"></strong><span id="reason"></span></div>
  ${initial.host ? `<div id="sharing"><small>Private invite · ${initial.internet ? "Internet" : "LAN or shared VPN"}</small><div class="copyRow"><input id="invite" readonly aria-label="Guest invitation"><button id="copy">Copy link</button></div></div>` : ""}
  </section><section>
  <div id="roster">${packForm(game)}<fieldset id="draft"></fieldset><p id="packNote" hidden>This faction deploys its five supplied profiles as a complete 100-point squad.</p></div>
  </section></div>
  <div class="launchActions"><span role="alert" id="launchError"></span>${initial.host ? '<button id="cancelRoom">End hosting</button>' : ""}<button id="confirm"></button></div>`,
  );
  launchFrame("Battle lobby");
  backdrop(game.scene);
  const faction = $("#faction-" + side),
    cta = $("#confirm");
  $("#faction-" + (1 - side))
    .closest("label")
    .remove();
  faction.parentElement.firstChild.textContent =
    "Your faction · " + (side ? "Orange" : "Blue");
  if (initial.host) {
    $("#cancelRoom").onclick = () => send("closeRoom");
  }
  faction.onchange = () => {
    $("#draft").hidden = !!faction.value;
    $("#packNote").hidden = !faction.value;
    paint();
  };
  builder($("#draft"), data, picks, (s, ok) => {
    picks = s;
    legal = ok;
    paint();
  });
  faction.onchange();
  function paint() {
    const expired = data.result !== null,
      locked = data.ready[side],
      rematchWait = !!data.rematchPending,
      preview = side === 1 && (!data.joined || rematchWait);
    const teams = teamNames(data.scenario);
    for (let i = 0; i < 2; i++) {
      const row = $(".seats .t" + i);
      row.textContent =
        (i === side ? "You" : i ? "Guest" : "Host") +
        " · " +
        (i === side ? faction.selectedOptions[0].text : teams[i]);
      const state = document.createElement("b");
      state.textContent = data.ready[i]
        ? "Ready"
        : i && (!data.joined || rematchWait)
          ? rematchWait
            ? "Invited"
            : "Open"
          : expired
            ? "Timed out"
            : "Choosing";
      row.append(state);
    }
    $("#clock").textContent = expired
      ? "Time up"
      : data.seconds === null
        ? "60s"
        : data.seconds + "s";
    $("#clock").classList.toggle(
      "over",
      data.seconds !== null && data.seconds <= 10,
    );
    $("#reason").textContent = expired
      ? data.result === -1
        ? "Neither player was ready. No winner."
        : data.result === side
          ? "You win by forfeit. Your opponent ran out of time."
          : "You forfeited. Your opponent was ready when time ran out."
      : rematchWait
        ? side
          ? "The host proposed a rematch. Accept to start the 60s ready check."
          : "Waiting for your opponent to accept the rematch. Timer starts when they accept."
        : !data.joined
          ? "The timer starts when the guest joins. An unready player forfeits at zero."
          : locked
            ? "Ready. Waiting for your opponent."
            : "Both players must be ready to start. An unready player forfeits at zero.";
    faction.disabled = $("#draft").disabled =
      locked || expired || posting || preview;
    cta.textContent = preview
      ? rematchWait
        ? "Accept rematch"
        : "Join lobby"
      : locked
        ? "Unready"
        : "Ready";
    cta.hidden = expired;
    cta.disabled = posting || (!preview && !locked && !faction.value && !legal);
    if (initial.host) {
      $("#copy").disabled = !data.invite;
      if (data.invite && $("#invite").value !== data.invite)
        invitation(data.invite);
      else if (data.connecting) $("#invite").placeholder = "Connecting tunnel…";
      else if (data.publishing)
        $("#invite").placeholder = "Preparing link · " + data.publishing + "s";
      $("#sharing").hidden = data.joined || expired || data.offline === true;
      if (data.offline) {
        $("#launchError").textContent =
          data.tunnelError ??
          "Internet link closed. End hosting and create a new lobby.";
        cta.disabled = true;
      }
      $("#cancelRoom").textContent = expired ? "Back to setup" : "End hosting";
    }
  }
  function sync(next) {
    if (next.phase === "battle") {
      closed = true;
      return enter(next);
    }
    if (next.phase !== "lobby" || next.generation !== data.generation) {
      closed = true;
      location.reload();
      return;
    }
    data = next;
    paint();
  }
  async function send(action, more = {}) {
    if (posting || closed) return;
    posting = true;
    revision++;
    paint();
    $("#launchError").textContent = "";
    try {
      await sync(await api({ action, generation: data.generation, ...more }));
    } catch (e) {
      $("#launchError").textContent = e.message;
    } finally {
      posting = false;
      if (!closed) paint();
    }
  }
  cta.onclick = () =>
    side && (!data.joined || data.rematchPending)
      ? send("join")
      : send("ready", {
          ready: !data.ready[side],
          id: faction.value,
          squad: faction.value ? zero() : picks,
        });
  let failed = 0;
  async function poll() {
    if (closed || data.result !== null) return;
    if (!posting) {
      const seq = revision;
      try {
        const next = await api();
        if (!closed && seq === revision) {
          if (failed) $("#launchError").textContent = "";
          failed = 0;
          await sync(next);
        }
      } catch (e) {
        if (closed) return;
        $("#launchError").textContent =
          e.message === "Failed to fetch"
            ? "Host unavailable. Reconnecting…"
            : e.message;
        if (++failed >= 8) {
          closed = true;
          cta.disabled = true;
          $("#launchError").textContent =
            "Lobby unavailable. Reopen the invitation to reconnect.";
        }
      }
    }
    if (!closed) setTimeout(poll, 450);
  }
  setTimeout(poll, 450);
}
