// Offline import of the two supplied art collections. Source GLBs are read-only.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { simplify, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
const root = process.argv[2] ?? "source-assets/Orks_vs_Humans";
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
await mkdir("public/miniatures", { recursive: true });
const sources = {
  "models/humans": ["power_trooper", "trooper_heavy", "trooper_leader"],
  "models/orks": [
    "nob_double_klaw",
    "ork_gunner",
    "plasma_ork",
    "ork_buzzsaw",
    "ork_mek",
  ],
  "models/vehicles": ["human_tank", "junk_tank", "human_walker", "ork_buggy"],
  glb: [
    "space_marine_trooper",
    "human_siege_tank",
    "human_dreadnought_walker",
    "ork_cyber_boy",
    "ork_mega_nob",
    "ork_scrap_tank",
    "ork_big_trakkk",
  ],
};
for (const [dir, names] of Object.entries(sources))
  for (const name of names) {
    if (process.argv[3] && !process.argv.slice(3).includes(name)) continue;
    const file = join(root, dir, name + ".glb"),
      out = "public/miniatures/" + name + ".glb";
    const doc = await io.read(file),
      r = doc.getRoot(),
      prim = r.listMeshes()[0].listPrimitives()[0];
    const count = () => prim.getIndices().getCount() / 3;
    const before = count(),
      mat = prim.getMaterial();
    for (const tex of r.listTextures()) {
      const albedo = tex === mat.getBaseColorTexture(),
        width = albedo ? 1536 : 1024;
      tex
        .setImage(
          await sharp(tex.getImage())
            .resize({ width, withoutEnlargement: true })
            .jpeg({ quality: albedo ? 91 : 87, chromaSubsampling: "4:4:4" })
            .toBuffer(),
        )
        .setMimeType("image/jpeg");
    }
    await doc.transform(
      simplify({
        simplifier:
          name === "nob_double_klaw"
            ? {
                ...MeshoptSimplifier,
                simplify: (indices, positions, stride, goal, error) =>
                  MeshoptSimplifier.simplifyWithAttributes(
                    indices,
                    positions,
                    stride,
                    prim.getAttribute("NORMAL").getArray(),
                    3,
                    [0.015, 0.015, 0.015],
                    null,
                    goal,
                    0.006,
                    ["Permissive"],
                  ),
              }
            : MeshoptSimplifier,
        ratio: Math.min(1, 78000 / before),
        error: 0.0018,
      }),
      prune(),
      meshopt({
        encoder: MeshoptEncoder,
        level: "medium",
        quantizeTexcoord: 14,
      }),
    );
    await io.write(out, doc);
    console.log(
      name,
      before,
      count(),
      ((await stat(out)).size / 1e6).toFixed(2) + " MB",
    );
  }
