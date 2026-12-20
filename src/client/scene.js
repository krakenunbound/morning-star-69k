import { avenue, streetGround } from "./avenue";
import { island, islandGround, islandLand, islandSurf } from "./island";
import { loadFigures } from "./miniatures";
import { vehicle } from "./vehicles";
import { fieldWorks, fieldHeight, orkGear, shelter } from "./field";
import { standard } from "./standards";
import { landscape, tracks, treadMarks } from "./terrain";
import { burn } from "./flame";
import { atmosphere } from "./weather";
import { wildGround, wilderness } from "./wilderness";
import { paintOrk } from "./ork";
import { buildFoundry } from "./foundry";
import { armoredInfantry } from "./armor";
import { hexOverlay, harbor } from "./surface";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const colors = [0x5bdcff, 0xff7349],
  gold = 0xffc260;
let seed = 45;
function rnd() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function texture(n, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = n;
  draw(c.getContext("2d"), n);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function ground(c, n) {
  let a = c.createImageData(n, n);
  const values = Float32Array.from({ length: 65536 }, () => rnd() - 0.5);
  function noise(x, y) {
    let i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j;
    let k = (i + 256 * j) & 65535;
    return (
      (values[k] * (1 - u) + values[(k + 1) & 65535] * u) * (1 - v) +
      (values[(k + 256) & 65535] * (1 - u) + values[(k + 257) & 65535] * u) * v
    );
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let i = (x + n * y) * 4,
        d =
          100 +
          noise(x / 180, y / 180) * 65 +
          noise(x / 52, y / 52) * 46 +
          noise(x / 13, y / 13) * 36 +
          noise(x / 4, y / 4) * 28 +
          rnd() * 46;
      a.data.set([d * 1.02, d * 0.93, d * 0.85, 255], i);
    }
  c.putImageData(a, 0, 0);
  for (let i = 0; i < 450; i++) {
    let x = rnd() * n,
      y = rnd() * n;
    c.beginPath();
    c.moveTo(x, y);
    let r = rnd() * 6;
    for (let j = 0; j < 20; j++) {
      r += rnd() * 1.6 - 0.8;
      c.lineTo(
        (x += Math.cos(r) * rnd() * 11),
        (y += Math.sin(r) * rnd() * 11),
      );
    }
    c.strokeStyle = "#1c18166b";
    c.lineWidth = rnd() * 2;
    c.stroke();
  }
  for (let i = 0; i < 85000; i++) {
    c.fillStyle = rnd() > 0.45 ? "#221d1955" : "#eadbc033";
    c.fillRect(rnd() * n, rnd() * n, rnd() * 5, rnd() * 3);
  }
  // worn central transport way
  c.fillStyle = "#22242a62";
  c.fillRect(0, 820, n, 408);
  for (let y of [826, 1218]) {
    c.fillStyle = "#cc994599";
    c.fillRect(0, y, n, 5);
    for (let x = 0; x < n; x += 50) c.fillRect(x, y + 10, 25, 4);
  }
  for (let x = 0; x < n; x += 127) {
    c.fillStyle = "#11192291";
    c.fillRect(x, 820, 3, 400);
    for (let y of [850, 1180])
      for (let j = 0; j < 5; j++) c.fillRect(x + 12, y + j * 5, 43, 3);
  }
  c.font = "bold 84px Arial";
  c.fillStyle = "#ddc39c65";
  c.fillText("07", 220, 1060);
  c.fillText("07", 1740, 1060);
  for (let i = 0; i < 26000; i++) {
    c.fillStyle = rnd() > 0.5 ? "#29242055" : "#92857655";
    c.fillRect(rnd() * n, 820 + rnd() * 408, rnd() * 6, rnd() * 5);
  }
}
export async function battlefield(g, onPick) {
  const theme = g.scene;
  seed = 45 + g.layout * 307 + theme * 67;
  const [width, height] = g.size,
    X = width / 2,
    Z = height / 2,
    scaleFactor = Math.max(width / 30, height / 22);

  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(39, 1, 0.09, 160 * scaleFactor),
    r = new T.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
  r.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  document.body.prepend(r.domElement);
  r.domElement.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    const toast = document.querySelector("#toast");
    if (toast) toast.textContent = "Graphics context lost · reload to resume";
  });
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  scene.background = new T.Color(0x283339);
  scene.fog = new T.FogExp2(0x283339, 0.012 / scaleFactor);
  const orbit = new OrbitControls(camera, r.domElement);
  orbit.maxPolarAngle = 1.49;
  orbit.minDistance = 2.35;
  orbit.maxDistance = 66 * scaleFactor;
  orbit.enableDamping = true;
  orbit.screenSpacePanning = false;
  function reset() {
    const fit = Math.max(1, (innerHeight / innerWidth) * 1.62);
    camera.position.set(-5.35, 26 * fit, 28 * fit).multiplyScalar(scaleFactor);
    orbit.target.set(-2.35 * scaleFactor, 0, 1);
    orbit.update();
  }
  reset();
  function resize() {
    r.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);
  scene.add(new T.HemisphereLight(0xcbe6ff, 0x99705b, 1.64));
  const sun = new T.DirectionalLight(0xffdfae, 3.1);
  sun.position.set(-14, 18, -16).multiplyScalar(scaleFactor);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -23 * scaleFactor,
    right: 23 * scaleFactor,
    bottom: -23 * scaleFactor,
    top: 23 * scaleFactor,
    near: 0.1,
    far: 65 * scaleFactor,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 3.2;
  scene.add(sun);
  const rim = new T.DirectionalLight(0x9edfff, 1.6);
  rim.position.set(8, 5, 8);
  scene.add(rim);
  const mat = (color, metalness = 0.28) =>
    new T.MeshStandardMaterial({ color, metalness, roughness: 0.72 });
  const lit = (color) => new T.MeshBasicMaterial({ color });
  const steel = mat(0x444d55),
    dark = mat(0x24272a),
    rust = mat(0x8c5035),
    brass = mat(0xd19245),
    stone = mat(0x827971, 0.05),
    lamp = lit(0xff9d43);
  const wear = texture(256, (c, n) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = "hsl(30,4%," + (73 + rnd() * 23) + "%)";
      c.fillRect(i, 0, 1, n);
    }
    for (let i = 0; i < 10000; i++) {
      c.fillStyle = rnd() > 0.5 ? "#30291f55" : "#ffffff33";
      c.fillRect(rnd() * 256, rnd() * 256, rnd() * 4, rnd() * 4);
    }
  });
  for (let m of [steel, stone, rust, dark, brass]) {
    m.map = wear;
    m.bumpMap = wear;
    m.bumpScale = 0.065;
  }
  const batches = new Map();
  function mesh(geo, m, x, y, z, parent = scene) {
    const obj = new T.Mesh(geo, m);
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = !m.isMeshBasicMaterial;
    if (parent) parent.add(obj);
    else {
      if (!batches.has(m)) batches.set(m, []);
      batches.get(m).push(obj);
    }
    return obj;
  }
  const box = (x, y, z, w, h, d, m) =>
    mesh(new T.BoxGeometry(w, h, d), m, x, y, z, null);
  const cyl = (x, y, z, w, h, m) =>
    mesh(new T.CylinderGeometry(w, w, h, 16), m, x, y, z, null);
  function ring(x, y, z, a, b, color, parent = scene, arc = 2 * Math.PI) {
    let o = mesh(
      new T.RingGeometry(a, b, 96, 1, 0, arc),
      lit(color),
      x,
      y,
      z,
      parent,
    );
    o.rotation.x = -Math.PI / 2;
    return o;
  }
  const land = theme === 9 ? islandLand(g) : theme ? landscape(g) : null;
  const route = theme === 2 ? tracks(g) : [];
  let updateTrees;
  let map = texture(2048, (c, n) => {
    if (theme === 9) islandGround(c, n, rnd);
    else if (theme === 6) streetGround(c, n, rnd, width, height);
    else if (theme) wildGround(c, n, theme, rnd);
    else ground(c, n);
    c.save();
    c.translate(n / 2, n / 2);
    const padding = theme ? 24 : 0;
    c.scale(n / (width + padding), n / (height + padding));
    treadMarks(c, route, rnd);
    // Seams, corner bolts and inset hatches on the outer aprons.
    if (!theme)
      for (let side of [-1, 1]) {
        c.save();
        c.scale(1, side);
        for (let x = -X; x < X; x += 3) {
          for (let z = Z * 0.202; z < Z - 0.5; z += 2.83) {
            c.strokeStyle = "#11161988";
            c.lineWidth = 0.024;
            c.strokeRect(x, z, 3, 2.83);
            c.fillStyle = "#1c202435";
            c.fillRect(x + 0.01, z + 0.01, 2.99, 2.81);
            for (let dx of [0.14, 2.86])
              for (let dz of [0.14, 2.69]) {
                c.beginPath();
                c.arc(x + dx, z + dz, 0.046, 0, Math.PI * 2);
                c.fillStyle = "#20201fc7";
                c.fill();
              }
            if (rnd() > 0.68) {
              c.fillStyle = "#1a1e23aa";
              c.fillRect(x + 0.37, z + 0.48, 2.26, 0.74);
              for (let k = 0; k < 18; k++) {
                c.fillStyle = "#818484a8";
                c.fillRect(x + 0.41 + k * 0.122, z + 0.537, 0.051, 0.62);
              }
            }
          }
        }
        c.restore();
      }
    for (let [i, [x, z, w, d]] of g.walls.entries()) {
      if (g.features[i] !== "structure") continue;
      c.shadowBlur = 48;
      c.shadowColor = "#030506";
      c.fillStyle = "#131519";
      c.fillRect(x - w, z - d, 2 * w, 2 * d);
      c.shadowBlur = 19;
      c.fillRect(x - w, z - d, 2 * w, 2 * d);
    }
    c.restore();
  });
  // use the full painted deck, aligned along the centre axis
  map.repeat.set(1, 1);
  let floor = mesh(
    land?.geo ?? new T.PlaneGeometry(width, height),
    new T.MeshStandardMaterial({
      map,
      vertexColors: !!theme,
      bumpMap: map,
      bumpScale: 0.17,
      roughness: 0.9,
    }),
    0,
    0,
    0,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const pickingFloor = theme
    ? new T.Mesh(new T.PlaneGeometry(width, height))
    : floor;
  pickingFloor.rotation.x = -Math.PI / 2;
  pickingFloor.updateMatrixWorld();
  if (!theme) box(0, -0.93, 0, width, 1, height, dark);
  const grid = hexOverlay(
      width,
      height,
      g.walls.filter((_, i) => ["water", "ravine"].includes(g.features[i])),
    ),
    sea = harbor(X, Z);
  scene.add(grid, sea);
  sea.visible = !theme || theme === 9;
  if (theme === 9) islandSurf(sea, X, Z);
  const smoke = texture(128, (c) => {
    let m = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    m.addColorStop(0, "white");
    m.addColorStop(0.42, "#ffffff88");
    m.addColorStop(1, "#ffffff00");
    c.fillStyle = m;
    c.fillRect(0, 0, 128, 128);
  });
  const plumes = [],
    fires = burn(scene, rnd);
  // The two standards stand in weighted sockets at the deployment ends.
  const flags = [-1, 1].map((side) => {
    const x = side * (X - 0.2),
      z = -side * 0.52 * Z;
    cyl(x, 0.11, z, 0.32, 0.22, dark);
    cyl(x, 0.25, z, 0.23, 0.12, steel);
    cyl(x, 0.34, z, 0.14, 0.08, brass);
    return standard(scene, texture, x, 0.3, z);
  });
  function ignite(x, h, z) {
    fires.add(x, h, z);
    for (let i = 0; i < 9; i++) {
      const o = new T.Sprite(
        new T.SpriteMaterial({
          map: smoke,
          color: 0x38322e,
          transparent: true,
          depthWrite: false,
        }),
      );
      scene.add(o);
      plumes.push({ o, x, z, h: h + 0.86, i });
    }
  }
  let rubble = stone,
    shale = dark;
  if (theme) {
    const build = theme === 9 ? island : theme === 6 ? avenue : wilderness;
    const materials = build({
      texture,
      scene,
      X,
      Z,
      theme,
      walls: g.walls,
      box,
      cyl,
      mesh,
      mat,
      lit,
      wear,
      steel,
      brass,
      dark,
      lamp,
      rnd,
      ignite,
      features: g.features,
      elevation: land.elevation,
      route,
    });
    updateTrees = materials.updateTrees;
    rubble = materials.light;
    shale = materials.rock;
  } else {
    for (let s of [-1, 1]) {
      for (let i = 1 - X; i < X; i++) {
        box(i, 0.04, Z * s, 0.98, 0.12, 0.23, steel);
        box(i, 0.112, Z * s, 0.05, 0.024, i % 5 ? 0.17 : 0.36, brass);
      }
      for (let z = 1 - Z; z < Z; z++)
        box(X * s, 0.04, z, 0.24, 0.12, 0.98, steel);
      for (let i = 0; i < 3; i++) {
        const x = s * (X + 0.6 + i * 0.98);
        cyl(x, -0.37, -4, 0.4, height + 10, rust).rotation.x = Math.PI / 2;
        for (let k = -Z - 7; k <= Z + 1; k += 3)
          cyl(x, -0.37, k, 0.49, 0.24, steel).rotation.x = Math.PI / 2;
      }
    }
    function stack(x, z, h, w) {
      cyl(x, h / 2 - 1, z, w, h + 2, steel);
      for (let j = 0; j < 7; j++)
        cyl(x, (h * j) / 6, z, w * 1.09, 0.21, j % 2 ? rust : dark);
      for (let k = 0; k < 12; k++) {
        let a = (k * Math.PI) / 6;
        box(
          x + w * Math.cos(a),
          h * 0.52,
          z + w * Math.sin(a),
          0.14,
          h * 0.94,
          0.14,
          rust,
        );
      }
      cyl(x, h + 0.11, z, w * 0.87, 0.05, lamp);
      for (let i = 0; i < 9; i++) {
        let o = new T.Sprite(
          new T.SpriteMaterial({
            map: smoke,
            color: 0x43434a,
            transparent: true,
            depthWrite: false,
          }),
        );
        scene.add(o);
        plumes.push({ o, x, z, h, i });
      }
    }
    for (let i = 0; i < 45; i++) {
      let x = rnd() * 82 - 41,
        z = -Z - 10 - rnd() * 21;
      let height = 2 + rnd() * 13;
      box(x, 0, z, 4, height, 4, steel);
      for (let j = 0; j < height / 2; j += 1.1) {
        box(x, j, z + 2, 4, 0.22, 0.17, dark);
        for (let k = -1.6; k < 2; k += 0.55)
          box(
            x + k,
            j + 0.35,
            z + 2,
            0.27,
            0.14,
            0.09,
            rnd() > 0.65 ? lamp : dark,
          );
      }
      if (i % 3 == 0) stack(x, z, 4 + rnd() * 11, 0.6 + rnd());
    }
    buildFoundry({
      X,
      Z,
      walls: g.walls.filter((_, i) => g.features[i] !== "wreck"),
      box,
      cyl,
      mesh,
      steel,
      brass,
      rust,
      stone,
      dark,
      lamp,
      lit,
      mat,
      rnd,
      wear,
    });
    for (const [i, [x, z, a, b]] of g.walls.entries()) {
      if (g.features[i] === "wreck") continue;
      box(x, 1.17, z, 2 * a, 2.34, 2 * b, stone);
      box(x, 0.25, z, 2 * a + 0.12, 0.5, 2 * b + 0.12, dark);
      box(x, 2.35, z, 2 * a + 0.1, 0.13, 2 * b + 0.1, steel);
      for (let s of [-1, 1])
        for (let t of [-1, 1]) {
          let X = x + s * (a - 0.13),
            Z = z + t * (b - 0.13);
          box(X, 1.28, Z, 0.37, 2.56, 0.37, steel);
          box(X, 2.2, Z, 0.39, 0.16, 0.39, brass);
        }
      if (a == b) {
        cyl(x, 2.5, z, 0.82, 0.28, dark);
        cyl(x, 2.65, z, 0.62, 0.06, lamp);
        ignite(x, 2.68, z);
      } else {
        for (let i = -0.66; i < 0.8; i += 0.33) {
          let X = x + (a > b ? i * a : 0),
            Z = z + (a > b ? 0 : i * b);
          box(
            X,
            1.48,
            Z,
            a > b ? 0.16 : 2 * a + 0.06,
            1.65,
            a > b ? 2 * b + 0.06 : 0.16,
            rust,
          );
          box(X, 2.43, Z, a > b ? 0.45 : 0.91, 0.04, a > b ? 0.91 : 0.4, dark);
        }
        for (let i = -4; i <= 4; i++) {
          let o = box(
            x + (a > b ? i * 0.27 : 0),
            0.76,
            z + (a > b ? 0 : i * 0.24),
            a > b ? 0.14 : 2 * a + 0.1,
            0.34,
            a > b ? 2 * b + 0.1 : 0.14,
            brass,
          );
          if (a > b) o.rotation.z = -0.48;
          else o.rotation.x = 0.48;
        }
      }
    }
  }
  const field = fieldWorks({
    floor,
    grid,
    scene,
    g,
    wear,
    box,
    cyl,
    mat,
    mesh,
    texture,
    rnd,
    land,
    steel,
    dark,
    brass,
  });
  const weather = atmosphere({
    scene,
    camera,
    sun,
    rim,
    floor,
    X,
    Z,
    scaleFactor,
    theme,
    texture,
    rnd,
    plumes,
  });
  weather.set(g.weather);
  for (let i = 0; i < 1750; i++) {
    let x = rnd() * width - X,
      z = rnd() * height - Z;
    let size =
      0.016 +
      rnd() ** 4 * (Math.abs(z) > Z - 2 || Math.abs(x) > X - 3 ? 0.34 : 0.104);
    if (
      land &&
      (land.elevation(x, z) !== 0 ||
        route.some(
          ([tx, tz]) => Math.hypot(tx - x, tz - z) < 0.87 + size * 1.5,
        ))
    )
      continue;
    const debris = mesh(
      new T.DodecahedronGeometry(size),
      i % 3 ? rubble : shale,
      x,
      0,
      z,
      null,
    );
    debris.rotation.set(rnd(), rnd(), rnd());
    debris.scale.set(0.5 + rnd(), 0.27 + rnd() * 0.59, 1.18);
  }
  for (let [m, arr] of batches) {
    // The distant skyline should never project a tower-sized rectangle
    // across the play area. Keep local cover shadows in a separate batch.
    const parts = [],
      skyline = [];
    for (const o of arr) {
      const far =
        Math.abs(o.position.x) > X + 0.6 || Math.abs(o.position.z) > Z + 0.6;
      o.updateMatrix();
      (far ? skyline : parts).push(
        (o.geometry.index
          ? o.geometry.toNonIndexed()
          : o.geometry
        ).applyMatrix4(o.matrix),
      );
    }
    if (parts.length) mesh(mergeGeometries(parts), m, 0, 0, 0);
    if (!skyline.length) {
      arr.length = 0;
      continue;
    }
    mesh(mergeGeometries(skyline), m, 0, 0, 0).castShadow = false;
    arr.length = 0;
  }
  function marker(cls, label) {
    let el = document.createElement("div");
    el.className = cls;
    el.innerHTML = label;
    document.querySelector("#markers").append(el);
    return el;
  }
  const goals = (g.rounds===0?[]:g.goals).map(([x, z], i) => {
    let o = new T.Group();
    scene.add(o);
    o.position.set(x, 0, z);
    ring(0, 0.026, 0, 1.43, 1.47, gold, o);
    for (let j = 0; j < 12; j++)
      ring(0, 0.03, 0, 1.54, 1.64, gold, o, 0.31).rotation.z =
        (j * Math.PI) / 6;
    mesh(new T.CylinderGeometry(0.82, 1, 0.022, 16), steel, x, 0.001, z);
    ring(0, 0.016, 0, 0.58, 0.65, gold, o);
    const base = g.mission === 2 && i !== 1;
    const label = marker(
      base ? "objective base" : "objective",
      base ? "HQ " + (i === 0 ? 1 : 2) : "ABC"[i],
    );
    if (g.mission === 1 || base) {
      // A slim aerial at the perimeter keeps the pad available for a miniature.
      mesh(
        new T.CylinderGeometry(0.022, 0.04, 1.62, 10),
        brass,
        x + 1.34,
        0.8,
        z,
      );
      const pennant = mesh(
        new T.PlaneGeometry(0.64, 0.34, 10, 3),
        new T.MeshStandardMaterial({ color: gold, side: T.DoubleSide }),
        x + 1.66,
        0.53,
        z,
      );
      const cloth = pennant.geometry.attributes.position;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      flags.push((t, wind) => {
        const h = g.hold[i];
        const side = h ? +(h > 0) : base ? +(i === 2) : -1;
        pennant.material.color.setHex(colors[side] ?? gold);
        pennant.position.y +=
          ((base && !h ? 1.36 : 0.48 + Math.abs(h) * 0.46) -
            pennant.position.y) *
          0.12;
        for (let k = 0; k < cloth.count; k++) {
          const d = cloth.getX(k) + 0.32;
          cloth.setZ(
            k,
            d * 0.18 * Math.sin(10 * d - (reduce ? 0 : t * wind * 4) + i),
          );
        }
        cloth.needsUpdate = true;
        pennant.geometry.computeVertexNormals();
      });
    }
    return { o, label };
  });
  const figures = await loadFigures(g, r);
  const models = {},
    loader = new GLTFLoader();
  await Promise.all(
    [
      ...new Set(
        g.units
          .filter((u, i) => !figures[i] && u.team === 1 && u.mesh !== "tank")
          .map((u) => u.mesh),
      ),
    ].map(async (key) => {
      const gltf = await loader.loadAsync("/" + key + ".glb");
      gltf.scene.traverse((o) => {
        if (o.isMesh) models[key] = o.geometry;
      });
    }),
  );
  const minis = g.units.map((u, i) => {
    const o = new T.Group();
    scene.add(o);
    if (u.mesh !== "tank") {
      o.scale.setScalar(u.radius);
      mesh(new T.CylinderGeometry(0.96, 1, 0.21, 48), dark, 0, 0.135, 0, o);
      mesh(
        new T.CylinderGeometry(0.98, 0.99, 0.05, 48),
        lit(colors[u.team]),
        0,
        0.11,
        0,
        o,
      );
      mesh(
        new T.CylinderGeometry(0.955, 0.955, 0.022, 48),
        new T.MeshStandardMaterial({
          map,
          bumpMap: map,
          bumpScale: 0.08,
          color: 0xa3a3a3,
        }),
        0,
        0.239,
        0,
        o,
      );
      ring(0, 0.251, 0, 0.895, 0.934, 0xbb8d4a, o);
    } else ring(0, 0.04, 0, u.radius - 0.07, u.radius, colors[u.team], o);
    let body =
      figures[i] ??
      (u.mesh === "tank"
        ? vehicle(u.team, wear)
        : u.team
          ? mesh(
              paintOrk(models[u.mesh], i),
              new T.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.52,
                metalness: 0.32,
              }),
              0,
              0.25,
              0,
              o,
            )
          : armoredInfantry(i, wear));
    if (figures[i] || u.mesh === "tank") {
      o.add(body);
    } else if (!u.team) {
      body.position.y = 0.25;
      o.add(body);
    } else orkGear(body, i);
    if (!figures[i] && u.mesh === "tank") body.scale.setScalar(u.radius / 1.44);
    body.rotation.y =
      u.mesh === "tank"
        ? ((u.team ? -1 : 1) * Math.PI) / 2
        : u.team
          ? [-1.32, -1.78, -1.45, -1.96][i - 4]
          : 1.25;
    const label = marker(
      "tag t" + u.team,
      "<span>" + u.name + "</span><div></div>",
    );
    label.onclick = () => onPick(i);
    label.onpointermove = () => {
      pointer = { index: i };
    };
    return { o, label, body, heading: body.rotation.y, recoil: -10000 };
  });
  const halo = ring(0, 0.05, 0, 1.015, 1.075, colors[0]),
    arc = ring(0, 0.045, 0, 1.085, 1.12, 0xffffff, scene, 1.1);
  const zone = ring(0, 0.06, 0, 0.993, 1, colors[0]),
    area = ring(0, 0.06, 0, 3.95, 4, 0xff6335);
  const linePositions = new Float32Array(6);
  const lineGeo = new T.BufferGeometry();
  lineGeo.setAttribute("position", new T.BufferAttribute(linePositions, 3));
  const line = new T.Line(lineGeo, new T.LineBasicMaterial({ color: gold }));
  line.frustumCulled = false;
  scene.add(line);
  const heldKeys = new Set();
  const clearKeys = () => heldKeys.clear();
  addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (
      document.querySelector("dialog")?.open ||
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    const k = e.key.toLowerCase();
    if (
      [
        "w",
        "a",
        "s",
        "d",
        "arrowup",
        "arrowdown",
        "arrowleft",
        "arrowright",
        "shift",
      ].includes(k)
    ) {
      if (k.startsWith("arrow")) e.preventDefault();
      heldKeys.add(k);
    }
  });
  addEventListener("keyup", (e) => heldKeys.delete(e.key.toLowerCase()));
  addEventListener("blur", clearKeys);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearKeys();
  });
  const camFwd = new T.Vector3(),
    camRight = new T.Vector3(),
    panVec = new T.Vector3(),
    worldUp = new T.Vector3(0, 1, 0);
  let lastFrameMs;
  let selected = 0,
    mode = "",
    pointer,
    down,
    tags = true;
  // All clients preview the legal centers supplied by the Rust host.
  const flatHex = (inner, outer) =>
    new T.RingGeometry(inner * 0.5, outer * 0.5, 6, 1, Math.PI / 6).rotateX(
      -Math.PI / 2,
    );
  const available = new T.InstancedMesh(
    flatHex(0, 1.11),
    new T.MeshBasicMaterial({
      color: 0x50dafa,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
    1024,
  );
  available.frustumCulled = false;
  available.count = 0;
  scene.add(available);
  const cursor = new T.Group();
  for (const [inner, outer, opacity] of [
    [0, 1.12, 0.39],
    [1.045, 1.15, 0.96],
  ]) {
    const marker = new T.Mesh(
      flatHex(inner, outer),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity,
        depthWrite: false,
        depthTest: false,
      }),
    );
    marker.renderOrder = 5;
    cursor.add(marker);
  }
  cursor.visible = false;
  scene.add(cursor);
  function cell(point) {
    let best,
      score = Infinity;
    for (const offset of [0, 1]) {
      const x = Math.round(point.x - offset * 0.5) + offset * 0.5;
      const z =
        (Math.round(point.z / Math.sqrt(3) - offset * 0.5) + offset * 0.5) *
        Math.sqrt(3);
      const d = (point.x - x) ** 2 + (point.z - z) ** 2;
      if (d < score) {
        score = d;
        best = new T.Vector3(x, 0, z);
      }
    }
    return best;
  }
  function reachable(p) {
    return g.destinations[selected].some(
      ([x, z]) => x === p.x && Math.abs(z - p.z) < 0.001,
    );
  }
  const ray = new T.Raycaster();
  function pick(e) {
    ray.setFromCamera(
      new T.Vector2(
        (e.clientX / innerWidth) * 2 - 1,
        1 - (e.clientY / innerHeight) * 2,
      ),
      camera,
    );
    const p = ray.intersectObject(pickingFloor)[0]?.point;
    let id = -1,
      closest = Infinity;
    for (const [i, m] of minis.entries()) {
      if (!m.o.visible) continue;
      const hit = ray.intersectObject(m.o, true)[0];
      if (hit && hit.distance < closest) {
        closest = hit.distance;
        id = i;
      }
    }
    return { id, p };
  }
  const canvas = r.domElement;
  canvas.onpointerleave = () => {
    pointer = null;
  };
  canvas.onpointerdown = (e) => {
    down = [e.clientX, e.clientY];
  };
  canvas.onpointermove = (e) => {
    pointer = e;
  };
  canvas.onpointerup = (e) => {
    if (
      e.button ||
      !down ||
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5
    )
      return;
    const { id, p } = pick(e);
    if (id >= 0) onPick(id);
    else if (p) {
      const dest = mode === "move" ? cell(p) : p;
      if (mode !== "move" || reachable(dest)) onPick(-1, [dest.x, dest.z]);
    }
  };
  let bursts = [];
  let popups = [];
  function spawnPopup(x, y, z, text, cls = "") {
    const el = document.createElement("div");
    el.className = "popup " + cls;
    el.textContent = text;
    document.querySelector("#markers").append(el);
    popups.push({
      el,
      pos: new T.Vector3(x, y, z),
      born: performance.now(),
    });
  }
  function shoot([a, b, blast, dice]) {
    const shooter = g.units.findIndex(
      (u) => u.p[0] === a[0] && u.p[1] === a[1],
    );
    if (shooter >= 0) {
      const m = minis[shooter];
      m.heading = Math.atan2(b[0] - a[0], b[1] - a[1]);
      m.recoil = performance.now();
      m.body.rotation.y = m.heading;
    }
    const start = new T.Vector3(
        a[0],
        g.units[shooter]?.mesh === "tank" ? 1.24 : 0.82,
        a[1],
      ),
      end = new T.Vector3(b[0], 0.79, b[1]);
    let beam = mesh(
      new T.CylinderGeometry(0.045, 0.045, start.distanceTo(end), 6),
      lit(0xffe287),
      0,
      0,
      0,
    );
    beam.position.lerpVectors(start, end, 0.5);
    beam.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      end.clone().sub(start).normalize(),
    );
    const flash = new T.PointLight(0xff7b24, 65, 9);
    flash.position.copy(end);
    scene.add(flash);
    let sparks = Array.from({ length: blast ? 55 : 18 }, () => {
      let o = mesh(
        new T.IcosahedronGeometry(0.055),
        lit(rnd() > 0.5 ? 0xff7c24 : 0xffeb9f),
        ...end.toArray(),
      );
      o.userData.v = new T.Vector3(
        rnd() - 0.5,
        rnd(),
        rnd() - 0.5,
      ).multiplyScalar(blast ? 10 : 5);
      return o;
    });
    bursts.push({ beam, flash, sparks, t: performance.now() });
  }
  function firePreview(attacker, target, isBlast) {
    const d = Math.hypot(attacker.p[0] - target.p[0], attacker.p[1] - target.p[1]);
    const bonuses = [];
    let dice = attacker.dice;
    if (attacker.role === "Assault" && d <= 8) {
      dice += 2;
      bonuses.push("+2 Assault");
    } else if (attacker.role === "Sharpshooter" && !attacker.moved) {
      dice += 1;
      bonuses.push("+1 Steady");
    } else if (attacker.role === "Sapper" && target.mesh === "tank") {
      dice += 2;
      bonuses.push("+2 vs Armor");
    }
    const cover = attacker.role !== "Flamer" && !!shelter(g, target, target.p);
    const guard = target.role === "Bulwark";
    const blocked = (cover ? 1 : 0) + (guard ? 1 : 0);
    const p = (7 - attacker.hit) / 6;
    // Exact expected damage max(0, Binomial(dice, p) - blocked)
    let exp = 0;
    const comb = (n, k) => {
      let r = 1;
      for (let i = 1; i <= k; i++) r = (r * (n - i + 1)) / i;
      return r;
    };
    for (let k = blocked + 1; k <= dice; k++) {
      exp += (k - blocked) * comb(dice, k) * p ** k * (1 - p) ** (dice - k);
    }
    const notes = [
      `${dice}D6 · ${attacker.hit}+`,
      ...bonuses,
      ...(cover ? ["−1 Cover"] : attacker.role === "Flamer" && shelter(g, target, target.p) ? ["Ignores Cover"] : []),
      ...(guard ? ["−1 Bulwark"] : []),
      `~${exp.toFixed(1)} dmg`,
    ];
    if (isBlast) {
      const hitUnits = g.units.filter(
        (w) =>
          w.hp > 0 &&
          w !== target &&
          Math.hypot(w.p[0] - target.p[0], w.p[1] - target.p[1]) <= 4,
      );
      const foes = hitUnits.filter((w) => w.team !== attacker.team).length;
      const allies = hitUnits.filter((w) => w.team === attacker.team).length;
      if (foes || allies)
        notes.push(
          `Splash: ${foes} foe${foes === 1 ? "" : "s"}` +
            (allies ? `, ${allies} ally!` : ""),
        );
    }
    return notes.join(" · ");
  }
  function update(state, id, action, labels = true) {
    selected = id;
    mode = action;
    tags = labels;
    const prevUnits = g.rev !== state.rev ? g.units : null;
    if (state.rev !== g.rev && state.shot) shoot(state.shot);
    g = state;
    if (prevUnits && state.log.length > 1) {
      let anyLoss = false;
      state.units.forEach((u, i) => {
        const old = prevUnits[i];
        if (!old) return;
        const parts = [];
        if (u.shield < old.shield) parts.push(`−${old.shield - u.shield} SH`);
        if (u.armor < old.armor) parts.push(`−${old.armor - u.armor} AR`);
        if (u.hp < old.hp) parts.push(`−${old.hp - u.hp} HP`);
        if (parts.length) {
          anyLoss = true;
          const y = fieldHeight(g, u, u.p[0], u.p[1]) + (u.mesh === "tank" ? 2.4 : 2.1);
          spawnPopup(u.p[0], y, u.p[1], parts.join(" "), u.hp === 0 ? "ko" : "dmg");
        }
      });
      if (!anyLoss && state.shot) {
        const [, to] = state.shot;
        const log0 = state.log[0] ?? "";
        const label = log0.includes("Blocked") ? "BLOCKED" : "MISS";
        spawnPopup(to[0], 2.1, to[1], label, "miss");
      }
    }
    const legal = mode === "move" ? g.destinations[selected] : [];
    available.count = legal.length;
    legal.forEach(([x, z], i) =>
      available.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.15, z)),
    );
    available.instanceMatrix.needsUpdate = true;

    for (const [i, m] of minis.entries()) {
      let u = g.units[i];
      m.o.visible = u.hp > 0;
      const changed = !m.goal || m.goal.x !== u.p[0] || m.goal.z !== u.p[1];
      if (changed && m.goal && g.log.length > 1) {
        m.heading = Math.atan2(u.p[0] - m.goal.x, u.p[1] - m.goal.z);
        m.from = m.o.position.clone();
      } else if (!m.goal || g.log.length === 1) {
        m.o.position.set(u.p[0], 0, u.p[1]);
        m.from = m.o.position.clone();
      }
      m.goal = new T.Vector3(u.p[0], 0, u.p[1]);
      if (changed) m.start = performance.now();
      const targeting =
        (action === "fire" || action === "blast") && u.team !== g.turn;
      m.label.classList.toggle("valid", targeting && g.sight[id][i]);
      m.label.firstChild.textContent =
        u.name +
        (targeting
          ? g.sight[id][i]
            ? " · HIT " + g.units[id].hit + "+"
            : " · NO SHOT"
          : "");
      m.label.lastChild.innerHTML = [["shield",u.max_shield],["armor",u.max_armor],["hp",u.max]].map(([stat,max])=>Array.from({length:max},(_,j)=>'<i class="'+stat+(j<u[stat]?" live":"")+'"></i>').join("")).join("");
      m.label.classList.toggle("selected", id === i);
    }
    for (let [i, m] of goals.entries()) {
      let c = colors[g.control[i]] ?? gold;
      m.o.children.forEach((o) => o.material.color.setHex(c));
      m.label.style.color = "#" + c.toString(16).padStart(6, "0");
    }
  }
  function project(label, o, h, show) {
    let p = o.position.clone();
    p.y += h;
    p.project(camera);
    label.hidden = !show || p.z > 1 || p.z < -1;
    label.style.left = (p.x + 1) * 50 + "%";
    label.style.top = (1 - p.y) * 50 + "%";
  }
  function frame(ms) {
    let t = ms * 0.001;
    const dt =
      lastFrameMs === undefined
        ? 0
        : Math.min(0.05, Math.max(0, (ms - lastFrameMs) * 0.001));
    lastFrameMs = ms;
    const fwdIn =
      (heldKeys.has("w") || heldKeys.has("arrowup") ? 1 : 0) -
      (heldKeys.has("s") || heldKeys.has("arrowdown") ? 1 : 0);
    const sideIn =
      (heldKeys.has("d") || heldKeys.has("arrowright") ? 1 : 0) -
      (heldKeys.has("a") || heldKeys.has("arrowleft") ? 1 : 0);
    if ((fwdIn || sideIn) && dt > 0 && !document.querySelector("dialog")?.open) {
      camera.getWorldDirection(camFwd);
      camFwd.y = 0;
      if (camFwd.lengthSq() < 1e-4) {
        camFwd.copy(camera.up);
        camFwd.y = 0;
      }
      if (camFwd.lengthSq() < 1e-4) camFwd.set(0, 0, -1);
      camFwd.normalize();
      camRight.crossVectors(camFwd, worldUp).normalize();
      panVec
        .set(0, 0, 0)
        .addScaledVector(camFwd, fwdIn)
        .addScaledVector(camRight, sideIn)
        .normalize();
      const speed =
        Math.max(6, camera.position.distanceTo(orbit.target) * 0.95) *
        (heldKeys.has("shift") ? 2 : 1);
      const prevX = orbit.target.x,
        prevZ = orbit.target.z;
      orbit.target.x = T.MathUtils.clamp(prevX + panVec.x * speed * dt, -X, X);
      orbit.target.z = T.MathUtils.clamp(prevZ + panVec.z * speed * dt, -Z, Z);
      camera.position.x += orbit.target.x - prevX;
      camera.position.z += orbit.target.z - prevZ;
    }
    orbit.target.clamp(new T.Vector3(-X, 0, -Z), new T.Vector3(X, 1.6, Z));
    orbit.update();
    const minCamY =
      (land ? land.elevation(camera.position.x, camera.position.z) : 0) + 1.62;
    if (theme && camera.position.y < minCamY) {
      camera.position.y = minCamY;
      camera.lookAt(orbit.target);
    }
    updateTrees?.(camera, t, weather.wind);
    field(t, weather.wind, camera);
    camera.updateMatrixWorld();
    sea.material.uniforms.time.value = t;
    fires.update(t);
    weather.update(t);
    sea.material.uniforms.stormStrength.value = Math.min(
      1,
      Math.max(0, weather.wind - 0.78),
    );
    for (const flag of flags) flag(t, weather.wind);
    sea.material.uniforms.haze.value
      .copy(scene.fog.color)
      .convertLinearToSRGB();
    sea.material.uniforms.density.value = scene.fog.density;
    for (let b of bursts) {
      let a = (ms - b.t) / 1000;
      b.flash.intensity = Math.max(0, 80 - a * 180);
      b.beam.visible = a < 0.15;
      for (let s of b.sparks) {
        s.position.copy(b.flash.position).addScaledVector(s.userData.v, a);
        s.position.y -= 7 * a * a;
        s.scale.setScalar(Math.max(0, 1 - a));
      }
      if (a > 1) {
        for (let o of [b.beam, b.flash, ...b.sparks]) {
          scene.remove(o);
          o.geometry?.dispose();
          o.material?.dispose();
        }
      }
    }
    bursts = bursts.filter((b) => ms - b.t < 1000);
    for (const pop of popups) {
      const age = (ms - pop.born) / 1400;
      if (age >= 1) {
        pop.el.remove();
        continue;
      }
      const p = pop.pos.clone();
      p.y += age * 1.35;
      p.project(camera);
      pop.el.hidden = p.z > 1 || p.z < -1;
      pop.el.style.left = (p.x + 1) * 50 + "%";
      pop.el.style.top = (1 - p.y) * 50 + "%";
      pop.el.style.opacity = String(1 - age * age);
    }
    popups = popups.filter((pop) => ms - pop.born < 1400);
    minis.forEach(({ o, label, from, goal, start }, i) => {
      if (goal)
        o.position.lerpVectors(
          from,
          goal,
          T.MathUtils.smoothstep(ms - start, 0, 400),
        );
      o.position.y = fieldHeight(g, g.units[i], o.position.x, o.position.z);
      const m = minis[i],
        moving =
          from && goal && from.distanceToSquared(goal) > 0.001
            ? Math.sin(Math.PI * T.MathUtils.clamp((ms - start) / 400, 0, 1))
            : 0;
      const kick = Math.exp(-Math.max(0, ms - m.recoil) / 143);
      const body = m.body;
      body.rotation.y +=
        Math.atan2(
          Math.sin(m.heading - body.rotation.y),
          Math.cos(m.heading - body.rotation.y),
        ) * 0.24;
      body.userData.drive?.(t + i * 1.67, kick, moving);
      if (g.units[i].mesh !== "tank") {
        body.position.y =
          0.25 + 0.081 * moving * Math.abs(Math.sin((ms - start) * 0.017));
        body.rotation.z = 0.047 * moving * Math.sin((ms - start) * 0.031);
      }
      project(
        label,
        o,
        o.scale.y *
          (body.userData.label ??
            (g.units[i].mesh === "tank"
              ? 3.35
              : g.units[i].mesh === "boss"
                ? 3.05
                : 2.97)),
        tags && o.visible,
      );
    });
    goals.forEach(({ o, label }) => project(label, o, 0.44, tags));
    let u = g.units[selected],
      center = minis[selected].o.position;
    for (let a of [halo, arc, zone]) {
      a.position.x = center.x;
      a.position.z = center.z;
      a.visible = u.hp > 0;
    }
    halo.position.y = center.y + 0.05;
    arc.position.y = center.y + 0.047;
    zone.position.y = center.y + 0.06;
    halo.scale.setScalar(u.radius);
    arc.scale.setScalar(u.radius);
    halo.material.color.setHex(colors[u.team]);
    arc.rotation.z = t;
    zone.visible = !!mode;
    zone.scale.setScalar(mode === "move" ? u.speed : u.range);
    line.visible = area.visible = cursor.visible = false;
    if (mode && pointer) {
      let { p, id } =
        pointer.index === undefined ? pick(pointer) : { id: pointer.index };
      if (id >= 0) p = minis[id].o.position;
      if (p) {
        const moving = mode === "move";
        if (moving) p = cell(p);
        const py = moving
          ? fieldHeight(g, u, p.x, p.z)
          : id >= 0
            ? minis[id].o.position.y
            : 0;
        const valid = moving && reachable(p);
        if (moving) {
          cursor.visible = true;
          cursor.position.set(p.x, py + 0.16, p.z);
          cursor.children.forEach((o) =>
            o.material.color.setHex(valid ? 0x54edff : 0xff4a32),
          );
        }
        line.visible = true;
        const posAttr = line.geometry.attributes.position;
        posAttr.setXYZ(0, center.x, center.y + 0.38, center.z);
        posAttr.setXYZ(1, p.x, py + 0.38, p.z);
        posAttr.needsUpdate = true;
        let d = Math.hypot(center.x - p.x, center.z - p.z);
        line.material.color.setHex(
          moving
            ? valid
              ? 0x54edff
              : 0xff4632
            : d > u.range
              ? 0xff4632
              : gold,
        );
        if (mode === "blast") {
          area.visible = true;
          area.position.set(p.x, py + 0.08, p.z);
        }
        const targetUnit =
          !moving && id >= 0 && g.units[id].team !== g.turn && g.units[id].hp > 0
            ? g.units[id]
            : null;
        document.querySelector("#distance").textContent =
          d.toFixed(1) +
          "″" +
          (moving ? (valid ? " · Clear" : " · Unavailable") : "") +
          (moving && valid && shelter(g, u, [p.x, p.z])
            ? " · " + shelter(g, u, [p.x, p.z]) + " cover"
            : "") +
          (targetUnit
            ? g.sight[selected][id]
              ? " · " + firePreview(u, targetUnit, mode === "blast")
              : " · Blocked / Out of range"
            : "");
      }
    }
    r.render(scene, camera);
  }
  r.setAnimationLoop(frame);
  return {
    update,
    weather: weather.set,
    grid(value) {
      grid.visible = value;
    },
    reset,
    focus() {
      const p = minis[selected].o.position;
      const front = minis[selected].body.rotation.y;
      const unit = g.units[selected];
      const zoom = unit.mesh === "tank" ? unit.radius / 1.44 : unit.radius;
      // Try frontal inspection angles before moving above intervening cover.
      for (const bias of [0, 0.57, -0.57, 1, -1, 1.57, -1.57]) {
        const dx = Math.sin(front + bias),
          dz = Math.cos(front + bias);
        camera.position
          .copy(p)
          .add(new T.Vector3(dx * 6.24, 4.42, dz * 6.24).multiplyScalar(zoom));
        let clear = true;
        for (let d = 1; d < 4.8 * zoom; d += 0.16) {
          const x = p.x + d * dx,
            z = p.z + d * dz;
          if (
            g.walls.some(
              ([a, b, w, h]) =>
                Math.abs(x - a) < w + 0.46 && Math.abs(z - b) < h + 0.46,
            ) ||
            minis.some(
              (m, k) =>
                k !== selected &&
                m.o.visible &&
                Math.hypot(m.o.position.x - x, m.o.position.z - z) <
                  g.units[k].radius + 0.2,
            )
          ) {
            clear = false;
            break;
          }
        }
        if (clear) break;
        camera.position.y = 7.1;
      }
      orbit.target.copy(p).setY(Math.min(1.6, 1.2 * zoom));
      orbit.update();
    },
    top() {
      // Fit the deck in the unobstructed region between the HUD panels.
      const left = innerWidth > 1130 ? 248 : 212;
      const right = 80;
      const scale = Math.min(
        (innerWidth - left - right) / (width + 1),
        (innerHeight - 200) / (height + 1),
      );
      const distance =
        innerHeight /
        (2 * scale * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
      orbit.target.set((right - left) / (2 * scale), 0, 15 / scale);
      camera.position.copy(orbit.target).add(new T.Vector3(0, distance, 0.01));
      orbit.update();
    },
  };
}
