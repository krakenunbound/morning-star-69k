const builtIn = ["Space Marines", "Orks"];

export function teamNames(game) {
  return game.factions.map(
    (id, i) => game.packs.find((pack) => pack.id === id)?.name ?? builtIn[i],
  );
}

export function packForm(game) {
  const choices = builtIn.map((name, team) => {
    const select = document.createElement("select");
    select.id = "faction-" + team;
    select.add(new Option(name, ""));
    for (const pack of game.packs)
      select.add(
        new Option(pack.name, pack.id, game.factions[team] === pack.id),
      );
    return `<label>${team ? "Orange" : "Blue"} faction${select.outerHTML}</label>`;
  });
  return '<div class="commanders factions">' + choices.join("") + "</div>";
}

export function packChoice() {
  return [0, 1].map(
    (i) => document.getElementById("faction-" + i)?.value ?? "",
  );
}

// Never send the invitation token to a URL supplied by a model or a manifest.
export async function packAsset(path) {
  if (!/^\/pack-media\/[a-z0-9_-]+\/[a-z0-9_-]+\.(glb|wav|mp3)$/.test(path))
    throw Error("Invalid pack asset");
  const response = await fetch(path, {
    headers: { "X-Table": location.hash.slice(1) },
    redirect: "error",
  });
  if (!response.ok) throw Error("Unavailable pack asset");
  return response.arrayBuffer();
}
