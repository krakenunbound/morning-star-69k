const levels = ["Easy", "Medium", "Hard", "Magnus"];
const read = (key, fallback) =>
  sessionStorage.getItem("battle." + key) ?? fallback;
export const command = {
  mode: read("mode", "solo"),
  army: +read("army", 0),
  blue: +read("blue", 1),
  red: +read("red", 1),
  paused: false,
  cpu(team) {
    return (
      this.mode === "watch" || (this.mode === "solo" && this.army !== team)
    );
  },
  skill(team) {
    return team ? this.red : this.blue;
  },
  label(team) {
    return levels[this.skill(team)];
  },
};
export function setup() {
  const select = (key, name, choices) =>
    `<label data-choice="${key}">${name}<select id="cmd-${key}">${choices.map(([value, text]) => `<option value="${value}" ${String(command[key]) === String(value) ? "selected" : ""}>${text}</option>`).join("")}</select></label>`;
  const options = levels.map((n, i) => [i, n]);
  return (
    '<div class="commanders">' +
    select("mode", "Battle mode", [
      ["solo", "Player vs Computer"],
      ["watch", "Computer vs Computer"],
      ["hotseat", "Hotseat · two players"],
    ]) +
    select("army", "Your army", [
      [0, "Blue faction"],
      [1, "Orange faction"],
    ]) +
    select("blue", "Blue difficulty", options) +
    select("red", "Orange difficulty", options) +
    "</div>"
  );
}
export function setupControls() {
  const mode = document.querySelector("#cmd-mode"),
    army = document.querySelector("#cmd-army");
  if (!mode) return;
  mode.onchange = army.onchange = () => {
    const solo = mode.value === "solo";
    for (const key of ["army", "blue", "red"])
      document.querySelector('[data-choice="' + key + '"]').hidden =
        key === "army"
          ? !solo
          : mode.value === "hotseat" ||
            (solo && +army.value === (key === "blue" ? 0 : 1));
  };
  mode.onchange();
}
export function saveControls() {
  for (const key of ["mode", "army", "blue", "red"]) {
    const el = document.querySelector("#cmd-" + key);
    if (!el) continue;
    sessionStorage.setItem("battle." + key, el.value);
    command[key] = key === "mode" ? el.value : +el.value;
  }
  command.paused = false;
}
