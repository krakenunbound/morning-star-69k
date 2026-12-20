// Run from the project root. The private archive is optional for a normal build.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { posix } from "node:path";

const includeSources = process.argv.includes("--sources");
const record = process.argv.includes("--record");
async function inventory(dir, rows) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = posix.join(dir, entry.name);
    if (entry.isDirectory()) await inventory(path, rows);
    else if (entry.isFile()) {
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(path)) hash.update(chunk);
      rows.push(hash.digest("hex") + "  " + path);
    } else throw Error("Expected a local file or folder at " + path);
  }
}

for (const [file, dirs] of [
  ["assets.sha256", ["public", "icons", "effects", "music"]],
  ...(includeSources ? [["sources.sha256", ["source-assets"]]] : []),
]) {
  const rows = [];
  for (const dir of dirs) await inventory(dir, rows);
  const manifest = rows.sort((a,b) => a.slice(66) < b.slice(66) ? -1 : 1).join("\n") + "\n";
  if (record) await writeFile(file, manifest);
  else {
    const previous = new Set((await readFile(file, "utf8")).trimEnd().split(/\r?\n/));
    for (const row of rows) {
      if (!previous.delete(row)) throw Error("Added or changed file " + row.slice(66));
    }
    if (previous.size) throw Error("Missing file " + [...previous][0].slice(66));
  }
  console.log(record ? "Recorded" : "Verified", file, rows.length, "files");
}
