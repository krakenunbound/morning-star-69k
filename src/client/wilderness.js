import { ecology, weathering } from "./ecology";
import { forest } from "./spruce";
import * as T from "three";

export function wildGround(c, n, theme, rnd) {
  const ice = theme === 2;
  const base = [
    null,
    [192, 129, 80],
    [168, 193, 205],
    [83, 76, 92],
    [133, 136, 78],
    [96, 88, 90],
    [137, 124, 102],
    [92, 106, 63],
    [128, 102, 72],
    [99, 99, 104],
  ][theme];
  const data = c.createImageData(n, n),
    noise = Float32Array.from({ length: 65536 }, () => rnd() - 0.5);
  function value(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j,
      k = (i + j * 256) & 65535;
    return (
      (1 - v) * (noise[k] * (1 - u) + noise[(k + 1) & 65535] * u) +
      v * (noise[(k + 256) & 65535] * (1 - u) + noise[(k + 257) & 65535] * u)
    );
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = value(x / 241, y / 241),
        b = value(x / 59, y / 59),
        d = value(x / 13, y / 13);
      const ripple = Math.sin(x * 0.036 + y * 0.104 + 4 * b + 8 * a);
      const h =
        a * 68 + b * 44 + d * 22 + (rnd() - 0.5) * 31 + ripple * (ice ? 3 : 8);
      const g = h;
      const k = (x + n * y) * 4;
      data.data[k] = base[0] + g;
      data.data[k + 1] = base[1] + g;
      data.data[k + 2] = base[2] + g;
      data.data[k + 3] = 255;
    }
  c.putImageData(data, 0, 0);
  for (let j = 0; j < 22500; j++) {
    const x = rnd() * n,
      y = rnd() * n;
    c.fillStyle = rnd() < 0.5 ? "#fff4cf3a" : "#38281e43";
    c.fillRect(x, y, rnd() * 7, rnd() * 3);
  }
  if (theme >= 3) weathering(c, n, theme, rnd);
  if (theme === 1) {
    for (let i = 0; i < 130; i++) {
      const x = rnd() * n,
        y = rnd() * n;
      if (Math.abs(x - n * 0.5) > 140 && Math.abs(y - n * 0.5) > 157) continue;
      c.save();
      c.translate(Math.round(x / 103) * 103, Math.round(y / 84) * 84);
      c.rotate((rnd() - 0.5) * 0.09);
      c.strokeStyle = "#3d2a2044";
      c.lineWidth = 3;
      c.strokeRect(-49, -39, 97, 77);
      c.fillStyle = "#f0c98d31";
      c.fillRect(-48, -38, 96, 76);
      c.restore();
    }
  }
}
export function wilderness(options) {
  if (options.theme >= 3) return ecology(options);
  const {
    scene,
    X,
    Z,
    theme,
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
    ignite,
    features,
    elevation,
    route,
  } = options;
  const ice = theme === 2;
  const rock = mat(ice ? 0x526272 : 0x905036, 0.06),
    light = mat(ice ? 0xdeebf1 : 0xdda367, 0.03),
    mid = mat(ice ? 0x899ba4 : 0xb67546, 0.08),
    wood = mat(ice ? 0x564637 : 0x713a26, 0.09),
    roof = mat(0x354651, 0.32);
  for (const m of [rock, light, mid, wood, roof]) {
    m.map = wear;
    m.bumpMap = wear;
    m.bumpScale = 0.08;
  }
  const cone = (x, y, z, r1, r2, h, m, n = 10) =>
    mesh(new T.CylinderGeometry(r2, r1, h, n), m, x, y, z, null);
  const stone = (x, y, z, w, h, d, m, detail = 0) => {
    const o = mesh(new T.DodecahedronGeometry(1, detail), m, x, y, z, null);
    o.scale.set(w, h, d);
    o.rotation.set(rnd() * 0.23, rnd() * 6.28, rnd() * 0.16);
    return o;
  };
  const trees = [];
  function pillar(x, z, h, r) {
    box(x, 0.08, z, r * 2.7, 0.83, r * 2.7, rock);
    for (let i = 0; i < 6; i++) {
      cone(
        x,
        ((i + 0.5) * h) / 6,
        z,
        r * (1 - i * 0.025),
        r * (0.98 - i * 0.025),
        h / 6 - 0.026,
        i % 3 ? mid : light,
        12,
      );
    }
    for (const y of [0.58, h - 0.59, h - 0.34])
      cyl(x, y, z, r * 1.13, 0.14, brass);
    box(x, h, z, 2.45 * r, 0.43, 2.45 * r, light);
  }
  for (let i = 0; i < 195; i++) {
    const sign = i % 2 ? 1 : -1;
    let x = sign * (X + 3 + rnd() * 9),
      z = (rnd() - 0.5) * (2 * Z + 24);
    if (i % 4 < 2) {
      z = sign * (Z + 3 + rnd() * 9);
      x = (rnd() - 0.5) * (2 * X + 24);
    }
    const y = elevation(x, z);
    if (
      y < 0 ||
      Math.max(Math.abs(x) - X, Math.abs(z) - Z) > 12 ||
      (Math.abs(Math.abs(x) - X - 3.2) < 2.6 &&
        Math.abs(z + Math.sign(x) * 8) < 2.7)
    )
      continue;
    if (ice && rnd() < 0.72) trees.push([x, y, z, 2.4 + rnd() * 5.6]);
    else
      stone(
        x,
        y - 0.21,
        z,
        0.62 + rnd() * 1.88,
        0.56 + rnd() * 2,
        0.75 + rnd() * 1.65,
        rnd() < 0.55 ? rock : mid,
      );
  }
  for (let s of [-1, 1]) {
    if (!ice) {
      // Monumental sandstone gates beyond the combat area.
      const z = s * (Z + 12);
      for (let j = -3; j <= 3; j++)
        pillar(j * 4, z, j === s * 3 ? 3.8 : 8, 0.98);
      box(-s * 2, 8.53, z, 22.3, 0.82, 2.07, rock);
      box(-s * 2, 9.03, z, 22.8, 0.2, 2.46, brass);
      box(-s * 2, 9.36, z, 23.2, 0.54, 2.5, light);
      for (let j = -9; j <= 9; j++)
        box(-s * 2 + j, 8.49, z, 0.27, 0.61, 2.17, brass);
      for (let j = -2; j <= 2; j++)
        pillar(s * (X + 5), j * 4, 2 + rnd() * 5, 0.86);
    } else {
      const x = s * (X + 3.2),
        z = -s * 8;
      for (let a of [-1, 1])
        for (let b of [-1, 1]) {
          box(x + a * 1.15, 2.8, z + b * 1.15, 0.24, 6.5, 0.24, wood);
          box(x + a * 1.15, 2.7, z, 0.18, 5.3, 0.16, steel).rotation.x =
            b * 0.47;
        }
      box(x, 5.62, z, 3.25, 0.38, 3.25, wood);
      box(x, 6.71, z, 2.71, 1.97, 2.71, roof);
      box(x, 6.89, z, 2.75, 0.59, 2.75, lamp);
      for (let a of [-1, 1])
        for (let b of [-1, 1])
          box(x + a * 1.31, 6.9, z + b * 1.31, 0.22, 1.23, 0.22, wood);
      cone(x, 8.09, z, 2.82, 0.31, 1.3, light, 4).rotation.y = Math.PI / 4;
      cyl(x, 9.32, z, 0.051, 2.5, steel);
    }
  }
  for (const [i, [x, z, a, b]] of walls.entries()) {
    const kind = features[i];
    if (kind === "water") continue;
    if (kind === "grove") {
      for (let k = -1; k <= 1; k++) {
        const u = x + (rnd() - 0.5) * 0.48,
          v = z + k * b * 0.69;
        trees.push([u, 0, v, k === 0 ? 4.48 : 2.5 + rnd() * 0.85]);
        stone(u, 0.16, v, 0.59, 0.53, 0.56, rock);
      }
      continue;
    }
    if (kind !== "structure") {
      for (let j = 0; j < 18; j++) {
        const u = x + (rnd() - 0.5) * a * 1.8,
          v = z + (rnd() - 0.5) * b * 1.8;
        const y = elevation(u, v);
        if (
          y < -0.38 ||
          route.some(([tx, tz]) => Math.hypot(tx - u, tz - v) < 1.4)
        )
          continue;
        const d = 0.19 + rnd() * 0.38;
        stone(
          u,
          y - 0.07,
          v,
          d,
          d * (0.64 + rnd()),
          d * 0.84,
          rnd() < 0.35 ? mid : rock,
        );
      }
      continue;
    }
    if (a === b) {
      for (let j = 0; j < 5; j++)
        box(
          x,
          j * 0.418 + 0.21,
          z,
          1.98 - j * 0.105,
          0.408,
          1.98 - j * 0.105,
          j % 2 ? mid : rock,
        );
      cyl(x, 2.14, z, 0.88, 0.21, brass);
      cone(x, 2.36, z, 0.55, 0.94, 0.36, dark);
      cyl(x, 2.54, z, 0.78, 0.081, lamp);
      ignite(x, 2.58, z);
      continue;
    }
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
    if (ice) {
      slab(0, 1, 0, L * 2, 2, D * 2, roof);
      for (let s of [-1, 1]) {
        for (let j = 0; j < 7; j++)
          slab(0, 0.18 + j * 0.27, D * s, L * 2, 0.243, 0.13, wood);
        slab(0, 1.41, s * (D + 0.092), L * 1.64, 0.29, 0.082, dark);
        slab(0, 1.43, s * (D + 0.14), 0.61, 0.067, 0.057, lamp);
        slab(s * (L - 0.22), 1, 0, 0.23, 2.14, D * 2 + 0.29, steel);
      }
      slab(0, 2.07, 0, 2 * L + 0.22, 0.23, D * 2 + 0.37, light);
      for (let k = -1; k <= 1; k += 2) {
        slab(k * (L - 0.32), 2.21, 0, 0.128, 0.075, D * 2 + 0.38, steel);
        slab(k * (L - 0.33), 1.47, 0, 0.168, 1.15, D * 2 + 0.354, steel);
      }
      slab(0, 2.23, 0, 1.18, 0.095, 0.73, roof);
      for (let j = -3; j <= 3; j++)
        slab(j * 0.14, 2.286, 0, 0.077, 0.044, 0.62, steel);
      for (let i = 0; i < 8; i++)
        stone(
          x + (rnd() - 0.5) * a * 1.82,
          2.18,
          z + (rnd() - 0.5) * b * 1.63,
          0.37,
          0.154,
          0.33,
          light,
        );
    } else {
      for (let j = 0; j < 5; j++) {
        const count = 3 + (j % 2);
        for (let k = 0; k < count; k++) {
          const u = ((k + 0.5) * 2 * L) / count - L;
          slab(
            u,
            j * 0.48 + 0.235,
            0,
            (2 * L) / count - 0.025,
            0.45,
            D * 2 - 0.04 * rnd(),
            [mid, light, rock][(k + j) % 3],
          );
        }
      }
      for (const s of [-1, 1]) {
        slab(s * (L - 0.18), 1.23, 0, 0.346, 2.52, 2 * D + 0.14, rock);
        slab(s * (L - 0.18), 2.35, 0, 0.431, 0.153, 2 * D + 0.23, brass);
        slab(0, 1.23, s * (D + 0.02), L * 1.47, 0.31, 0.08, dark);
        for (let j = -3; j <= 3; j++)
          slab(
            j * 0.17 * L,
            1.23,
            s * (D + 0.068),
            0.14,
            0.14,
            0.044,
            brass,
          ).rotation[wide ? "z" : "x"] = 0.785;
      }
      slab(0, 2.49, 0, L * 2 + 0.08, 0.172, 2 * D + 0.2, light);
      slab(0, 2.585, 0, L * 1.76, 0.033, D * 1.41, rock);
      for (let i = -3; i <= 3; i++) {
        const glyph = slab(i * 0.199 * L, 2.621, 0, 0.183, 0.046, 0.183, brass);
        glyph.rotation.y = 0.785;
      }
      for (const s of [-1, 1])
        slab(0, 2.62, D * 0.66 * s, L * 1.78, 0.067, 0.069, brass);
    }
  }
  return {
    rock,
    light,
    updateTrees: ice ? forest(scene, trees, rnd) : null,
  };
}
