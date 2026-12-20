import * as T from "three";
const clamp = (x) => Math.min(1, Math.max(0, x));
function ramp(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function hash(x, z) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = ramp(0, 1, x - i),
    v = ramp(0, 1, z - j);
  return (
    (1 - v) * ((1 - u) * hash(i, j) + u * hash(i + 1, j)) +
    v * ((1 - u) * hash(i, j + 1) + u * hash(i + 1, j + 1))
  );
}

// Find a through route in quarter-inch slices. Reserve the entire vehicle
// envelope, including room for diagonal steps and tread overhang.
export function tracks({ walls, goals, ground, size: [width, height] }) {
  const obstacles = walls.concat(
    ground.map(([, a]) => a),
    goals.map(([x, z]) => [x, z, 1, 1]),
  );
  const rows = [];
  for (let j = 0; j <= Math.round(height * 4); j++) {
    const z = j / 4 - height / 2,
      row = new Map();
    for (let i = 4; i < width * 4 - 3; i++) {
      const x = i / 4 - width / 2;
      if (
        obstacles.some(
          ([a, b, w, d]) =>
            Math.abs(x - a) < w + 1.15 && Math.abs(z - b) < d + 1.15,
        )
      )
        continue;
      const bias = (x - 3 * Math.sin(z * 0.23 + 0.4)) ** 2 * 0.014;
      if (!j) row.set(i, { x, z, cost: bias, step: 0 });
      else
        for (let step = -1; step <= 1; step++) {
          const prev = rows[j - 1].get(i - step);
          if (!prev) continue;
          const cost =
            prev.cost +
            bias +
            0.24 * Math.abs(step) +
            1.15 * Math.abs(step - prev.step);
          if (cost < (row.get(i)?.cost ?? Infinity))
            row.set(i, { x, z, cost, step, prev });
        }
    }
    if (!row.size) return [];
    rows.push(row);
  }
  const route = [];
  for (
    let node = [...rows.at(-1).values()].sort((a, b) => a.cost - b.cost)[0];
    node;
    node = node.prev
  )
    route.unshift([node.x, node.z]);
  for (let k = 0; k < 12; k++)
    for (let i = 1; i < route.length - 1; i++) {
      const [x, z] = route[i],
        mid = (route[i - 1][0] + 2 * x + route[i + 1][0]) / 4;
      if (
        !obstacles.some(
          ([a, b, w, d]) =>
            Math.abs(mid - a) < w + 1.05 && Math.abs(z - b) < d + 1.05,
        )
      )
        route[i][0] = mid;
    }
  return route;
}
export function treadMarks(c, route, rnd) {
  for (let i = 0; i < route.length; i++) {
    const [x, z] = route[i],
      a = route[Math.max(i - 1, 0)],
      b = route[Math.min(i + 1, route.length - 1)];
    c.save();
    c.translate(x, z);
    c.rotate(-Math.atan2(b[0] - a[0], b[1] - a[1]));
    c.globalAlpha =
      (0.55 + rnd() * 0.45) * Math.min(1, i / 12, (route.length - 1 - i) / 12);
    for (const u of [-0.56, 0.56]) {
      c.fillStyle = "#36475934";
      c.fillRect(u - 0.21, -0.16, 0.42, 0.32);
      c.fillStyle = "#2843579c";
      c.fillRect(u - 0.19, -0.074, 0.38, 0.14);
      c.fillStyle = "#eafaff99";
      c.fillRect(u - 0.2, -0.087, 0.4, 0.035);
      c.fillRect(u - 0.03, -0.05, 0.06, 0.08);
    }
    c.restore();
  }
}

export function landscape({ size: [width, height], scene, walls, features }) {
  const X = width / 2,
    Z = height / 2,
    ice = scene === 2;
  const biome = [3, 4, 5, 7, 8].includes(scene);
  const relief = walls.flatMap(([x, z, w, d], i) =>
    (!biome || features[i] === "ravine") &&
    ["ridge", "ravine", "rocks"].includes(features[i])
      ? [{ x, z, w, d, cut: features[i] === "ravine" }]
      : [],
  );
  function elevation(x, z) {
    const edge = Math.max(Math.abs(x) - X, Math.abs(z) - Z);
    let y = 0;
    if (edge > 0) {
      const f = noise(x * 0.13, z * 0.13),
        g = noise(x * 0.37, z * 0.37),
        ridge =
          1 - Math.abs(2 * noise(x * 0.058 + g * 0.1, z * 0.058 + f * 0.2) - 1);
      y =
        ramp(0, 8, edge) * (0.12 + 0.43 * f + 0.18 * g) +
        ramp(17, 43, edge) *
          (ridge ** 2 * 16 + 8 * f + 3 * g + noise(x, z) * 1.8);
      if (biome) {
        // Shallow basins carved into the rough ground beyond the combat zone.
        // The same elevation is sampled by all the plant and rock placements.
        const patch = noise(x * 0.08 + scene * 13.2, z * 0.08 - scene * 4.4);
        const banks = ramp(0.6, 3, edge) * (1 - ramp(10, 17, edge));
        const cut =
          scene === 5
            ? 1 - ramp(0.035, 0.14, Math.abs(patch + 0.12 * g - 0.52))
            : ramp(0.49, 0.75, patch + g * 0.1);
        y += banks * ((f - 0.29) * 2.2 - (scene === 4 ? 0.65 : 1.9) * cut);
      }
    }
    for (const h of relief) {
      const dx = Math.abs(x - h.x),
        dz = Math.abs(z - h.z);
      if (h.cut) {
        const u = (Math.sign(h.x) * (x - h.x) + h.w) / (2 * h.w);
        if (u <= 0 || u > 4 || dz > h.d + 1) continue;
        const across = Math.abs(z - h.z - 0.28 * Math.sin(x * 1.5)) / h.d;
        y -=
          (4 + noise(x * 2, z * 2)) *
          ramp(0, 0.4, u) *
          (1 - ramp(2, 4, u)) *
          (1 - ramp(0.38, 0.8 + 0.14 * noise(x * 3, z * 2), across));
      } else if (dx < h.w + 0.2 && dz < h.d + 0.2) {
        const r = Math.hypot(dx / (h.w + 0.2), dz / (h.d + 0.2));
        y +=
          (1 - ramp(0.19, 1, r)) *
          (1.28 + 1.07 * noise(x * 2, z * 2) + 0.32 * noise(x * 5, z * 5));
      }
    }
    if (scene === 1 && Math.abs(x) < 1.72)
      y -=
        (1 - ramp(0.93, 1.67, Math.abs(x))) *
        (0.72 + y) *
        (1 - ramp(Z + 8, Z + 13, Math.abs(z)));
    return y;
  }
  // Closely spaced vertices through the battle area, coarser towards the horizon.
  function axis(half) {
    const out = Array.from(
      { length: Math.round(half * 10) + 1 },
      (_, i) => i / 5 - half,
    );
    for (let i = 1; i <= 84; i++) {
      const v = half + i * 0.2 + i ** 3 * 0.00021;
      out.unshift(-v);
      out.push(v);
    }
    return out;
  }
  const xs = axis(X),
    zs = axis(Z);
  const geo = new T.PlaneGeometry(1, 1, xs.length - 1, zs.length - 1);
  const { position: p, uv, normal } = geo.attributes;
  let i = 0;
  for (const z of zs)
    for (const x of xs) {
      p.setXYZ(i, x, -z, elevation(x, z));
      // Fold remote UVs back into the unpainted border, never onto the tracks.
      const coord = (v, h) =>
        0.5 +
        (Math.sign(v) *
          (Math.abs(v) <= h
            ? Math.abs(v)
            : h + 11 - Math.abs(((Math.abs(v) - h) % 22) - 11))) /
          (h * 2 + 24);
      uv.setXY(i++, coord(x, X), coord(-z, Z));
    }
  geo.computeVertexNormals();
  const colors = new Float32Array(p.count * 3);
  for (i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = -p.getY(i),
      y = p.getZ(i),
      s = normal.getZ(i);
    const snow = ramp(
      0.48,
      0.87,
      s + 0.12 * (noise(x * 2, z * 2) - 0.5) + 0.15 * ramp(6, 18, y),
    );
    const v = (0.23 + 0.77 * snow) * (0.15 + 0.85 * ramp(-4, 0, y));
    if (biome) {
      const patch =
        noise(x * 0.29, z * 0.29) * 0.45 +
        noise(x * 0.11 + 13, z * 0.11) * 0.55;
      const tint =
        scene === 3
          ? [0.55, 1.3, 1.12]
          : scene === 4
            ? [1.4, 0.94, 0.56]
            : scene === 7
              ? [0.46, 1.41, 0.92]
              : scene === 8
                ? [0.72, 1.19, 0.69]
                : [1.3, 0.62, 0.45];
      const blend = ramp(0.28, 0.71, patch) * (0.45 + 0.55 * snow);
      const shade = v * (0.84 + 0.22 * noise(x * 1.8, z * 1.8));
      for (let j = 0; j < 3; j++)
        colors[3 * i + j] = shade * (1 + (tint[j] - 1) * blend);
    } else colors.set(ice ? [v, v, v] : [v ** 0.62, v ** 0.83, v], i * 3);
  }
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  return { geo, elevation };
}
