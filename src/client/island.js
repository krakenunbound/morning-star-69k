import { SimplexNoise } from "three/addons/math/SimplexNoise.js";
import * as T from "three";

const tau = Math.PI * 2;
const smooth = T.MathUtils.smoothstep;

// A rounded reef with long coves and shorter scallops. The same signed
// distance controls the island mesh, high-water line and animated breakers.
function coast(x, z, X, Z) {
  const u = Math.max(0, Math.abs(x) - X),
    v = Math.max(0, Math.abs(z) - Z);
  return (
    Math.hypot(u, v) -
    6.7 -
    1.13 * Math.sin(x * 0.42 + z * 0.23) -
    0.84 * Math.cos(z * 0.58 - x * 0.16) -
    0.35 * Math.sin(x * 1.39 - z * 1.04)
  );
}

export function islandLand({ size: [w, d] }) {
  const X = w * 0.5,
    Z = d * 0.5;
  let state = 264;
  const noise = new SimplexNoise({
    random: () => (state = (state * 16807) % 2147483647) / 2147483647,
  });
  function elevation(x, z) {
    const r = coast(x, z, X, Z);
    const edge = Math.max(Math.abs(x) - X, Math.abs(z) - Z);
    if (edge <= 0.55) return 0;
    const bank =
      (0.18 * Math.sin(x * 1.6 + z * 0.45) +
        0.12 * Math.sin(x * 0.57 + z * 1.2) +
        0.26) *
      smooth(edge, 0.55, 2.3) *
      (1 - smooth(r, -4, -1));
    const pier = smooth(Math.abs(x - Math.sign(z) * X * 0.52), 1.38, 2.52);
    return bank * pier - 2.2 * smooth(r, -3.9, 3.9);
  }
  const geo = new T.PlaneGeometry(
    w + 24,
    d + 24,
    Math.ceil(4 * (w + 24)),
    Math.ceil(4 * (d + 24)),
  );
  const p = geo.attributes.position,
    colors = new Float32Array(p.count * 3);
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      z = -p.getY(j),
      y = elevation(x, z),
      r = coast(x, z, X, Z);
    p.setZ(j, y);
    const island =
      0.65 * noise.noise(x * 0.088, z * 0.106) +
      0.33 * noise.noise(x * 0.235, z * 0.277) +
      0.26 * noise.noise(x * 0.513, z * 0.671) +
      0.17 * noise.noise(x * 1.351, z * 1.671);
    const dune = 1 - smooth(r, -5.5, -2.55);
    const runway =
      1 - smooth(Math.abs(z), (d + 24) * 0.044, (d + 24) * 0.044 + 1.73);
    const grass = dune * smooth(island, -0.45, 0.23) * (1 - runway);
    const surf = 0.5 + 0.5 * smooth(y, -1.1, -0.24);
    const shade = surf * (1 + island * 0.27);
    colors.set(
      [
        shade * (1 - 0.77 * grass),
        shade * (1 - 0.47 * grass),
        shade * (1 - 0.74 * grass),
      ],
      3 * j,
    );
  }
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return { geo, elevation };
}

export function islandSurf(sea) {
  sea.material.uniforms.island.value = 1;
}

export function islandGround(c, n, rnd) {
  const grain = c.createImageData(n, n);
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++) {
      const idx = (y * n + x) * 4;
      const v =
        31 * (rnd() - 0.5) +
        5 * Math.sin(x * 0.13 + y * 0.17 + Math.sin(x * 0.031) * 3) +
        7 * Math.sin(x * 0.007 - y * 0.031) +
        4 * Math.cos(y * 0.063 + x * 0.08);
      grain.data[idx] = 214 + v;
      grain.data[idx + 1] = 186 + v;
      grain.data[idx + 2] = 139 + v;
      grain.data[idx + 3] = 255;
    }
  c.putImageData(grain, 0, 0);
  // A sun-bleached airstrip with tyre scuffs, repaired joints and threshold bars.
  const left = n * 0.212,
    right = n - left,
    span = right - left,
    mid = n / 2,
    h = n * 0.044;
  c.fillStyle = "#67665e";
  c.fillRect(left, mid - h, span, h * 2);
  for (let i = 0; i < 19; i++)
    for (let k = -1; k <= 0; k++) {
      const x = left + (span * i) / 19,
        y = mid + k * h;
      c.fillStyle = rnd() > 0.5 ? "#4b4b4937" : "#e7d9b526";
      c.fillRect(x, y, span / 19, h);
      c.strokeStyle = "#191c1e78";
      c.lineWidth = 2;
      c.strokeRect(x, y, span / 19, h);
    }
  for (const s of [-1, 1]) {
    c.fillStyle = "#eedebeab";
    c.fillRect(left, mid + s * h * 0.87, span, 4);
    for (let j = -3; j <= 3; j++)
      c.fillRect(mid + s * span * 0.467 - 21, mid + j * h * 0.205 - 5, 42, 10);
    c.fillStyle = "#f4c25fc4";
    for (let j = 0; j < 8; j++)
      c.fillRect(
        mid + s * (j * span * 0.045 + span * 0.04) - 15,
        mid - 3,
        30,
        6,
      );
    for (let j = 0; j < 150; j++) {
      c.fillStyle = "#211a140b";
      c.fillRect(
        mid + s * span * 0.32 - rnd() * 194,
        mid + (rnd() - 0.5) * h * 1.4,
        rnd() * 237,
        2,
      );
    }
  }
  for (let j = 0; j < 105; j++) {
    let x = left + span * rnd(),
      y = mid + h * (rnd() > 0.5 ? 1 : -1);
    const dir = Math.sign(mid - y);
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 15; k++)
      c.lineTo((x += rnd() * 11 - 5), (y += rnd() * 5 * dir));
    c.strokeStyle = "#2a201f7a";
    c.lineWidth = 0.6 + 1.5 * rnd();
    c.stroke();
  }
  for (let j = 0; j < 66000; j++) {
    c.fillStyle = rnd() > 0.5 ? "#3b332750" : "#eedaba5d";
    c.fillRect(n * rnd(), n * rnd(), rnd() * 6, 1 + rnd() * 3);
  }
}

// Palm leaflets are individually split to the central rachis. A single weighted
// mesh lets each palm and ginger cluster catch the same gust at its own phase.
function greenery(scene, rnd) {
  const vertices = [],
    colors = [],
    bend = [];
  function leaf(p, q, r, c, k, phase) {
    vertices.push(...p, ...q, ...r);
    for (const [i, f] of k.entries()) {
      colors.push(
        ...new T.Color(c).multiplyScalar([0.57, 0.96, 1.21][i]).toArray(),
      );
      bend.push(f, phase);
    }
  }
  function crown(x, y, z, radius, small = false) {
    const phase = rnd() * tau,
      n = small ? 9 : 14;
    for (let k = 0; k < n; k++) {
      const a = k * 2.4 + phase,
        dx = Math.cos(a),
        dz = Math.sin(a);
      const length = radius * (0.67 + 0.43 * rnd()),
        rise = small ? 0.6 + rnd() * 0.51 : 0.48 + rnd() * 0.55;
      const c = small
        ? [0x456e31, 0x639138, 0x8eaa48][k % 3]
        : [0x316234, 0x427937, 0x6f963a, 0x588435][k % 4];
      function point(u, v) {
        const span = Math.max(0, Math.sin(Math.PI * u)) ** 0.65;
        const side = radius * (small ? 0.156 : 0.188) * v * span;
        const along = length * u + Math.abs(side) * 0.73;
        return [
          x + dx * along + dz * side,
          y +
            length *
              (Math.sin(2.27 * u) * rise - (small ? 0.14 : 1.07) * u * u) -
            Math.abs(side) * 0.64,
          z + dz * along - dx * side,
        ];
      }
      const cuts = small ? 4 : 12;
      for (let j = 0; j < cuts; j++) {
        const u = j / cuts,
          v = (j + 1) / cuts;
        for (const s of [-1, 1]) {
          const weight = radius * 0.093;
          const p = point(u, 0),
            q = point(v, 0),
            tip = point(v, s * (0.8 + rnd() * 0.23)),
            base = point(u + (small ? 0 : 0.018), s);
          leaf(p, q, tip, c, [u * weight, v * weight, v * weight], phase);
          leaf(p, tip, base, c, [u * weight, v * weight, u * weight], phase);
        }
      }
    }
  }
  function finish() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.setAttribute("flex", new T.Float32BufferAttribute(bend, 2));
    geo.computeVertexNormals();
    const m = new T.MeshStandardMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      roughness: 0.84,
    });
    const wind = { value: new T.Vector2() };
    m.onBeforeCompile = (shader) => {
      shader.uniforms.breeze = wind;
      shader.vertexShader =
        "uniform vec2 breeze;attribute vec2 flex;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float gust = sin(position.z*.53+flex.y+1.52*breeze.x) + .37*sin(4.86*breeze.x+flex.y);
          transformed.x += flex.x*(.22+breeze.y)*gust;
          transformed.y += flex.x*.49*gust;`,
        );
    };
    const leaves = new T.Mesh(geo, m);
    leaves.receiveShadow = true;
    scene.add(leaves);
    return (t, w) => wind.value.set(t, w);
  }
  return { crown, finish };
}

export function island({
  scene,
  X,
  Z,
  walls,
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
  elevation,
}) {
  const rock = mat(0x585853, 0.05),
    light = mat(0xcdb68f, 0.05),
    concrete = mat(0xa99b79, 0.04);
  const olive = mat(0x617054, 0.15),
    zinc = mat(0xa2a78f, 0.31),
    rust = mat(0xb35932),
    wood = mat(0x745138, 0.03);
  const glass = mat(0x19303b, 0.5),
    bulb = lit(0xff4635),
    locator = lit(0x80ebed);
  for (const m of [rock, light, concrete, olive, zinc, rust, wood]) {
    m.map = wear;
    m.bumpMap = wear;
    m.bumpScale = 0.054;
  }
  const { crown, finish } = greenery(scene, rnd);
  const dishes = [],
    red = new T.Color(0xff4635);
  function stone(x, y, z, a, b, h) {
    const geo = new T.DodecahedronGeometry(1, 1);
    const p = geo.attributes.position,
      phase = rnd() * tau;
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j),
        v = p.getY(j),
        q = p.getZ(j);
      const r =
        0.96 + 0.14 * Math.sin(u * 5 + q * 6 + phase) * Math.cos(v * 8 + phase);
      p.setXYZ(j, u * r * a, (v * r + 0.1 * u) * h, q * r * b);
    }
    geo.computeVertexNormals();
    mesh(geo, rnd() < 0.66 ? rock : concrete, x, y, z, null);
  }
  function palm(x, y, z, h) {
    const a = rnd() * tau;
    const path = [0, 0.25, 0.54, 0.81, 1].map(
      (u) =>
        new T.Vector3(
          x + Math.sin(a) * h * u ** 1.7 * 0.21,
          y + h * u,
          z + Math.cos(a) * h * u ** 1.7 * 0.21,
        ),
    );
    const trunk = new T.CatmullRomCurve3(path);
    mesh(new T.TubeGeometry(trunk, 12, 0.119, 9, false), wood, 0, 0, 0, null);
    for (let k = 0; k < 10; k++) {
      const f = (k + 0.12) / 10,
        u = trunk.getPoint(f);
      const band = mesh(
        new T.CylinderGeometry(0.122, 0.151 - 0.019 * f, 0.069, 9),
        k % 4 ? wood : concrete,
        u.x,
        u.y,
        u.z,
        null,
      );
      band.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        trunk.getTangent(f),
      );
    }
    const top = path.at(-1);
    for (let k = 0; k < 4; k++) {
      mesh(
        new T.SphereGeometry(0.138, 7, 5),
        wood,
        top.x + 0.109 * Math.cos(k * 1.57),
        top.y - 0.089,
        top.z + 0.109 * Math.sin(k * 1.57),
        null,
      );
    }
    crown(top.x, top.y, top.z, h * 0.49);
    crown(x, y, z, 0.42 + rnd() * 0.29, true);
  }

  function bunker(x, z, a, b) {
    const wide = a > b,
      L = Math.max(a, b),
      D = Math.min(a, b);
    function slab(u, y, v, w, h, d, m) {
      return box(
        x + (wide ? u : v),
        y,
        z + (wide ? v : u),
        wide ? w : d,
        h,
        wide ? d : w,
        m,
      );
    }
    slab(0, 0.138, 0, 2 * L, 0.276, 2 * D, rock);
    slab(0, 0.664, 0, 1.97 * L, 0.854, 1.88 * D, concrete);
    slab(0, 1.202, 0, L * 1.87, 0.255, D * 1.79, glass);
    slab(0, 1.41, 0, L * 2.01, 0.176, D * 2.02, olive);
    slab(0, 1.522, 0, L * 1.91, 0.067, D * 1.88, zinc);
    for (const s of [-1, 1]) {
      for (const j of [-1, 0, 1]) {
        slab(
          j * (L - 0.141),
          0.802,
          s * (D - 0.087),
          0.203,
          1.24,
          0.212,
          olive,
        );
        slab(
          j * (L - 0.141),
          0.302,
          s * (D - 0.087),
          0.231,
          0.375,
          0.234,
          rock,
        );
      }
      for (let j = -4; j <= 4; j++) {
        slab(j * L * 0.191, 1.212, s * D * 0.898, 0.034, 0.253, 0.045, steel);
      }
      for (let j = 0; j < 6; j++)
        slab(
          s * (L - 0.008),
          0.38 + 0.121 * j,
          0,
          0.036,
          0.081,
          D * 1.19,
          steel,
        );
      slab(s * L, 1.14, 0, 0.076, 0.047, 0.278, locator);
      slab(s * 0.52 * L, 1.276, s * D * 0.925, 0.314, 0.033, 0.033, lamp);
      for (let j = 0; j < 4; j++)
        slab(s * (0.77 * L - j * 0.135), 1.581, 0, 0.081, 0.043, 0.6, steel);
    }
    slab(0, 1.61, 0, 0.56, 0.104, 0.51, olive);
    slab(0, 1.676, 0, 0.27, 0.041, 0.096, brass);
  }

  // Tracking dishes on a concrete coastwatch station, each independently
  // driven on its own azimuth bearing with a red obstruction beacon.
  function station(x, z, r) {
    const oct = (rt, rb, y, h, m) =>
      mesh(new T.CylinderGeometry(rt * r, rb * r, h, 8), m, x, y, z, null);
    oct(0.93, 1.01, 0.157, 0.314, rock);
    oct(0.78, 0.92, 0.75, 0.95, concrete);
    oct(0.75, 0.79, 1.284, 0.24, glass);
    oct(0.91, 0.91, 1.48, 0.164, olive);
    oct(0.83, 0.86, 1.59, 0.08, zinc);
    for (let j = 0; j < 8; j++) {
      const a = (j * tau) / 8;
      box(
        x + Math.sin(a) * r * 0.799,
        0.848,
        z + Math.cos(a) * r * 0.799,
        0.113,
        1.204,
        0.142,
        olive,
      ).rotation.y = a;
      box(
        x + Math.sin(a) * r * 0.728,
        1.279,
        z + Math.cos(a) * r * 0.728,
        0.104,
        0.034,
        0.133,
        locator,
      ).rotation.y = a;
    }
    cyl(x, 1.715, z, 0.45, 0.18, steel);
    cyl(x, 1.941, z, 0.21, 0.39, dark);
    const mount = new T.Group();
    mount.position.set(x, 2.11, z);
    scene.add(mount);
    dishes.push(mount);
    const dish = new T.Group();
    mount.add(dish);
    dish.rotation.x = 0.982;
    const bowl = new T.LatheGeometry(
      Array.from(
        { length: 12 },
        (_, i) => new T.Vector2(i * 0.066, 0.27 * (i / 11) ** 2),
      ),
      32,
    );
    const skin = zinc.clone();
    skin.side = T.DoubleSide;
    mesh(bowl, skin, 0, 0, 0, dish);
    const hoop = mesh(
      new T.TorusGeometry(0.726, 0.025, 7, 32),
      olive,
      0,
      0.27,
      0,
      dish,
    );
    hoop.rotation.x = Math.PI / 2;
    mesh(
      new T.CylinderGeometry(0.079, 0.107, 0.18, 12),
      rust,
      0,
      0.613,
      0,
      dish,
    );
    for (let j = 0; j < 3; j++) {
      const a = (j * tau) / 3,
        p = new T.Vector3(0.644 * Math.cos(a), 0.22, 0.644 * Math.sin(a)),
        q = new T.Vector3(0, 0.585, 0);
      const b = mesh(
        new T.CylinderGeometry(0.018, 0.018, p.distanceTo(q), 6),
        dark,
        p.x * 0.5,
        0.4025,
        p.z * 0.5,
        dish,
      );
      b.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        q.sub(p).normalize(),
      );
    }
    cyl(x + 0.44, 2.35, z - 0.45, 0.031, 1.48, steel);
    cyl(x + 0.44, 3.11, z - 0.45, 0.049, 0.1, bulb);
  }

  for (const [i, [x, z, a, b]] of walls.entries()) {
    if (i < 2) bunker(x, z, a, b);
    else if (i === 4 || i === 5) station(x, z, Math.min(a, b));
    else if (i === 6 || i === 7) {
      for (const k of [-1, 0, 1]) {
        const u = x + k * a * 0.564,
          v = z - k * b * 0.413;
        palm(u, 0, v, k === 0 ? 4.01 : 2.28 + rnd() * 0.74);
        stone(u, 0.17, v, a * 0.381, b * 0.452, 0.45);
      }
    } else {
      stone(x, 0.154, z, 0.91 * a, 0.94 * b, 1.19 + rnd() * 0.64);
      for (let j = 0; j < 12; j++) {
        const t = j * 2.4,
          u = x + 0.714 * a * Math.cos(t),
          v = z + 0.737 * b * Math.sin(t);
        stone(u, 0.1, v, a * 0.284, b * 0.251, 0.17 + rnd() * 0.512);
        if (j % 3 === 0) crown(u, 0.23, v, 0.41 + rnd() * 0.272, true);
      }
    }
  }

  // Scatter mangroves, palms and broken coral outside the deployment line.
  // Leave the runway approaches and the supply jetties unobstructed.
  for (let i = 0; i < 200; i++) {
    const s = i % 2 ? 1 : -1;
    const x =
      i % 4 < 2 ? s * (X + 0.71 + rnd() * 4.6) : (rnd() - 0.5) * (2 * X + 4);
    const z =
      i % 4 < 2 ? (rnd() - 0.5) * (2 * Z + 4) : s * (Z + 0.71 + rnd() * 4.6);
    const y = elevation(x, z);
    if (
      Math.abs(z) < 3.1 ||
      (Math.abs(x - Math.sign(z) * X * 0.52) < 2.14 && Math.abs(z) > Z) ||
      y < -0.86
    )
      continue;
    if (i % 6 === 0 && y > -0.25) palm(x, y - 0.13, z, 2.7 + rnd() * 2.14);
    else if (i % 3 === 0 || y < -0.1)
      stone(
        x,
        y - 0.088,
        z,
        0.29 + rnd() * 0.75,
        0.46 + rnd() * 0.71,
        0.21 + rnd() * 0.56,
      );
    else crown(x, y - 0.054, z, 0.39 + rnd() * 0.57, true);
  }
  for (const s of [-1, 1]) {
    const x = s * X * 0.52;
    for (let j = 0; j < 3; j++)
      box(
        x,
        0.056 + j * 0.1,
        s * (Z - 0.16 + j * 0.164),
        2.39,
        0.114,
        0.168,
        wood,
      );
    for (let j = 0; j < 38; j++) {
      const z = s * (Z + 0.48 + j * 0.324);
      box(x, 0.249, z, 2.47, 0.144, 0.311, j % 4 ? wood : concrete);
      if (j % 5 === 0)
        for (const k of [-1, 1]) {
          cyl(x + k * 1.14, -0.98, z, 0.118, 3.23, wood);
          cyl(x + k * 1.14, 0.595, z, 0.128, 0.094, brass);
        }
    }
    for (let j = 0; j < 3; j++) {
      const z = s * (Z + 7.24 + j * 1.19);
      const color = [olive, rust, zinc][j];
      box(x + s * 0.442, 0.781, z, 0.956, 0.919, 1.13, color);
      for (const k of [-1, 1]) {
        for (let i = -3; i <= 3; i++)
          box(
            x + s * 0.442 + k * 0.478,
            0.776,
            z + i * 0.142,
            0.043,
            0.756,
            0.041,
            color,
          );
        box(x + s * 0.442, 1.245, z + k * 0.397, 1.01, 0.062, 0.083, steel);
      }
    }
    for (let k = -3; k <= 3; k++) {
      const z = s * (Z + 12.94 + rnd() * 7.4);
      stone(
        -s * X * 0.66 + k * 1.25,
        -1.75,
        z,
        1.38 + rnd(),
        1.61 + rnd(),
        1.2 + rnd() * 3.02,
      );
    }
    for (let j = -3; j <= 3; j++) {
      const u = s * (X + 0.641);
      cyl(u, 0.11, j * 0.563, 0.047, 0.23, steel);
      cyl(u, 0.245, j * 0.563, 0.062, 0.078, locator);
    }
  }
  const animate = finish();
  return {
    light,
    rock,
    updateTrees(camera, t, wind) {
      animate(t, wind);
      for (const [i, dish] of dishes.entries())
        dish.rotation.y = i * Math.PI + t * 0.64;
      bulb.color
        .copy(red)
        .multiplyScalar(0.16 + 0.82 * Math.max(0, Math.sin(3 * t)) ** 10);
    },
  };
}
