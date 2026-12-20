const $ = (s) => document.querySelector(s);
const presets = { skirmish: 5, standard: 10, extended: 20 };
const ending =
  "Destroy all opposing models. No objectives, points or round limit.";
export const durationForm = `<section class="duration">
  <div class="lengthRow">
    <label>Battle length<select id="length">
      <option value="skirmish">Skirmish · 5 rounds</option>
      <option value="standard">Standard · 10 rounds</option>
      <option value="extended">Extended · 20 rounds</option>
      <option value="custom">Custom rounds</option>
      <option value="annihilation">Annihilation · unlimited</option>
    </select></label>
    <label id="customField" hidden>Rounds<input type="number" min="1" max="99" step="1" id="customRounds" required></label>
    <output id="lengthTotal" for="length tier mission customRounds scaleRounds"></output>
  </div>
  <div class="lengthChecks">
    <label><input type="checkbox" id="scaleRounds">Adjust for map size</label>
    <label><input type="checkbox" id="sudden">Sudden Death</label>
  </div>
  <p id="lengthNote"></p>
</section>`;

export function describeDuration(game, allowances) {
  const d = game.duration;
  if (d.mode === "annihilation") return ending;
  const base = presets[d.mode] ?? d.custom;
  const bonus =
    d.scale && d.mode !== "custom" ? allowances[game.tier][game.mission] : 0;
  const rounds = base + bonus;
  return (
    rounds +
    (rounds === 1 ? " round" : " rounds") +
    (bonus ? " (+" + bonus + " for travel)" : "") +
    (d.sudden ? " · Sudden Death on ties" : " · Ties are draws")
  );
}

export function setupDuration(game, data, missions) {
  const length = $("#length"),
    custom = $("#customRounds"),
    scale = $("#scaleRounds"),
    sudden = $("#sudden"),
    mission = $("#mission");
  length.value = game.duration.mode;
  custom.value = game.duration.custom;
  scale.checked = game.duration.scale;
  sudden.checked = game.duration.sudden;
  const choice = () => ({
    mode: length.value,
    custom:
      length.value === "custom" ? custom.valueAsNumber : game.duration.custom,
    scale: scale.checked,
    sudden: sudden.checked,
  });
  function refresh() {
    const d = choice(),
      exact = d.mode === "custom",
      unlimited = d.mode === "annihilation";
    const bonus = data.allowances[+$("#tier").value][+mission.value];
    const base = presets[d.mode] ?? d.custom;
    const extra = !exact && d.scale ? bonus : 0;
    custom.disabled = !exact;
    const valid = !exact || custom.checkValidity();
    $("#customField").hidden = !exact;
    scale.parentElement.hidden = exact || unlimited;
    sudden.parentElement.hidden = unlimited;
    mission.disabled = unlimited;
    mission.parentElement.hidden = unlimited;
    $("#missionInfo").hidden = unlimited;
    $("#missionInfo").textContent = missions[+mission.value];
    $("#lengthTotal").classList.toggle("adjusted", !unlimited && extra > 0);
    $("#lengthTotal").textContent = unlimited
      ? "No limit"
      : !valid
        ? "1–99"
        : base + extra + (base + extra === 1 ? " round" : " rounds");
    const travel = extra
      ? `+${extra} for travel. `
      : bonus && base < 10 + bonus
        ? `Allow ${bonus} extra round${bonus === 1 ? "" : "s"} for travel on this map. `
        : "";
    $("#lengthNote").textContent = unlimited
      ? ending
      : !valid
        ? "Choose a whole number from 1 to 99."
        : travel +
          (sudden.checked
            ? "Tied scores play on until one side leads after a full round."
            : "A tie at the limit ends in a draw.");
    $("#confirm").disabled = !valid;
  }
  for (const el of [length, scale, sudden, mission]) el.onchange = refresh;
  custom.oninput = refresh;
  refresh();
  return { refresh, choice };
}
