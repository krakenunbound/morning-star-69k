import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { packAsset } from "./packs";

// Art is independent of the host's movement radii and weapon profiles.
export const collections = [
  "Frontline · battle tanks",
  "Siege · heavy armor",
  "Outriders · walker and buggy",
  "Ironclad · walker and battlewagon",
  "Classic · original figures",
];
const models = {
  Vanguard: [
    "trooper_leader",
    "space_marine_trooper",
    "trooper_leader",
    "space_marine_trooper",
  ],
  Sentinel: ["trooper_heavy"],
  Lancer: ["power_trooper"],
  Warden: [
    "space_marine_trooper",
    "trooper_leader",
    "space_marine_trooper",
    "trooper_leader",
  ],
  "Klaw Boss": [
    "nob_double_klaw",
    "ork_mega_nob",
    "nob_double_klaw",
    "ork_mega_nob",
  ],
  Rippa: ["plasma_ork", "ork_cyber_boy", "ork_cyber_boy", "plasma_ork"],
  Grotfang: ["ork_gunner"],
  Skorcha: ["ork_buzzsaw", "ork_mek", "ork_buzzsaw", "ork_mek"],
  Rampart: [
    "human_tank",
    "human_siege_tank",
    "human_walker",
    "human_dreadnought_walker",
  ],
  Scrappa: ["junk_tank", "ork_scrap_tank", "ork_buggy", "ork_big_trakkk"],
};
const heights = {
  trooper_leader: 2.68,
  trooper_heavy: 2.52,
  power_trooper: 2.34,
  space_marine_trooper: 2.42,
  ork_mega_nob: 2.41,
  nob_double_klaw: 2.52,
  ork_mek: 2.52,
  ork_buzzsaw: 2.27,
  ork_gunner: 2.23,
  plasma_ork: 2.18,
  ork_cyber_boy: 2.15,
};
function fit(model, name, unit, env) {
  const armor = unit.mesh === "tank",
    walker = name.includes("walker");
  // Bake the export transform and meshopt quantization into model-space positions.
  model.updateMatrixWorld(true);
  let mesh;
  model.traverse((o) => {
    if (o.isMesh) mesh = o;
  });
  const geo = mesh.geometry,
    point = new T.Vector3(),
    matrix = mesh.matrixWorld;
  const normalMatrix = new T.Matrix3().getNormalMatrix(matrix);
  for (const key of ["position", "normal"]) {
    const source = geo.getAttribute(key);
    const dest = new T.Float32BufferAttribute(
      new Float32Array(source.count * 3),
      3,
    );
    for (let i = 0; i < source.count; i++) {
      point.fromBufferAttribute(source, i);
      if (key === "position") point.applyMatrix4(matrix);
      else point.applyNormalMatrix(normalMatrix);
      dest.setXYZ(i, point.x, point.y, point.z);
    }
    geo.setAttribute(key, dest);
  }
  geo.deleteAttribute("tangent");
  geo.computeBoundingBox();
  const box = geo.boundingBox,
    size = box.getSize(new T.Vector3()),
    center = box.getCenter(new T.Vector3());
  const scale = armor
    ? Math.min(
        4.35 / size.y,
        (unit.radius * (walker ? 1.85 : 2.32)) / Math.max(size.x, size.z),
      )
    : (heights[name] ?? 2.4) / size.y;
  // Balance the boots over the hex. Asymmetric barrels, packs and banners
  // can put the centre of the full bounding box well outside the stance.
  if (!armor) {
    const feet = new T.Box3();
    const attr = geo.getAttribute("position");
    const ankle = box.min.y + 0.085 * size.y;
    for (let i = 0; i < attr.count; i++) {
      if (attr.getY(i) <= ankle)
        feet.expandByPoint(point.fromBufferAttribute(attr, i));
    }
    if (!feet.isEmpty()) {
      const stance = feet.getCenter(point);
      center.x = stance.x;
      center.z = stance.z;
    }
  }
  geo.translate(-center.x, -box.min.y, -center.z);
  geo.scale(scale, scale, scale);
  const height = size.y * scale;
  const mat = mesh.material;
  mat.envMap = env;
  mat.envMapIntensity = 0.65;
  if (mat.map) mat.map.anisotropy = 4;
  mat.color.multiplyScalar(1.12);
  const body = new T.Mesh(geo, mat);
  body.name = name;
  body.castShadow = body.receiveShadow = true;
  body.position.y = armor ? 0.015 : 0.25;
  body.userData.label = height + body.position.y + 0.32;
  // Rest-space masks leave boots and tracks fixed while the upper body
  // scans, leans and recoils. Shadow geometry receives the same pose.
  const pose = { value: new T.Vector3() };
  const deform = (shader) => {
    shader.uniforms.pose = pose;
    shader.uniforms.figureHeight = { value: height };
    shader.vertexShader =
      "uniform float figureHeight;uniform vec3 pose;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 float h=position.y/figureHeight;
 float weight=smoothstep(.28,.72,h);
 float a=pose.x*weight;
 transformed.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xz;
 transformed.z+=pose.y*weight*(position.y-.36*figureHeight);
 transformed.y-=pose.y*weight*position.z;
 transformed.z-=pose.z*weight;`,
      );
  };
  const tinted = !unit.team && !unit.packModel && name !== "space_marine_trooper";
  mat.onBeforeCompile = (shader) => {
    deform(shader);
    // Cool the olive human armor while retaining warm metal and hazard paint.
    if (tinted)
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
 vec3 c=diffuseColor.rgb;
 float armorMask=1.-smoothstep(.03,.18,max(c.r-c.b,c.b-c.r));
 float lum=dot(c,vec3(.25,.65,.1));
 diffuseColor.rgb=mix(c,vec3(.36,.88,2.28)*lum,armorMask*.78);`,
      );
  };
  mat.customProgramCacheKey = () => `${name}:${tinted ? "blue" : "raw"}`;
  body.customDepthMaterial = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
  });
  body.customDepthMaterial.onBeforeCompile = deform;
  body.userData.drive = (t, kick, moving) => {
    const tracked = armor && !walker;
    const yaw =
      (tracked ? 0.036 : 0.093) * Math.sin(t * 1.31) +
      moving * (tracked ? 0 : 0.066) * Math.sin(t * 22);
    const lean =
      (tracked ? 0.003 : 0.022) * Math.sin(t * 2.1) +
      moving * (tracked ? 0.012 : 0.075) -
      kick * 0.078;
    pose.value.set(yaw * (1 - kick), lean, kick * (armor ? 0.11 : 0.045));
  };
  return body;
}
export async function loadFigures(game, renderer) {
  if (game.collection === 4 && !game.units.some((u) => u.packModel)) return [];
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const room = new RoomEnvironment(),
    generator = new T.PMREMGenerator(renderer);
  const env = generator.fromScene(room, 0.04).texture;
  generator.dispose();
  room.dispose();
  const figures = [];
  let completed = 0;
  const queue = game.units.entries();
  async function load() {
    for (const [i, u] of queue) {
      if (game.collection === 4 && !u.packModel) continue;
      const names = models[u.art ?? u.name],
        name = u.packModel ?? names?.[game.collection] ?? names?.[0];
      if (!name) continue;
      try {
        const gltf = u.packModel
          ? await loader.parseAsync(await packAsset(u.packModel), "")
          : await loader.loadAsync("/miniatures/" + name + ".glb");
        figures[i] = fit(gltf.scene, name, u, env);
      } catch (e) {
        console.warn("Using classic miniature for " + u.name, e);
      }
      document.querySelector("#toast").textContent =
        "Deploying miniatures · " + ++completed + " / " + game.units.length;
    }
  }
  await Promise.all([load(), load(), load()]);
  return figures;
}
