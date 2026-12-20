import * as T from "three";

// Lanes and crosswalks are drawn in gameplay units so they fit all street widths.
export function streetGround(c, n, rnd, width, height) {
  c.fillStyle = "#484951";
  c.fillRect(0, 0, n, n);
  c.save();
  c.translate(n / 2, n / 2);
  c.scale(n / (width + 24), n / (height + 24));
  const X = width / 2,
    Z = height / 2;
  for (const side of [-1, 1]) {
    c.fillStyle = "#bc9444";
    c.fillRect(-X - 12, side * 0.15, 2 * X + 24, 0.075);
    for (let z = 3; z < Z - 2; z += 3) {
      c.fillStyle = "#b1a998";
      for (let x = -X - 10; x < X + 11; x += 3)
        c.fillRect(x, z * side, 1.37, 0.077);
    }
    c.fillStyle = "#777477";
    c.fillRect(-X - 12, side * Z - 2, 2 * X + 24, 4);
    c.strokeStyle = "#26272b";
    c.lineWidth = 0.035;
    for (let x = -X - 11; x < X + 12; x += 1.4)
      for (let z = -2; z < 2; z += 1) c.strokeRect(x, side * Z + z, 1.4, 1);
    for (let z = -Z + 2.25; z < Z - 2.3; z += 0.66) {
      c.fillStyle = "#c7c3ad99";
      c.fillRect(side * X * 0.65 - 1.24, z, 2.48, 0.34);
    }
    for (let j = 0; j < 27; j++) {
      c.strokeStyle = "#14152134";
      c.lineWidth = 0.01 + rnd() * 0.06;
      c.beginPath();
      c.moveTo(-X, side * 2 + j * 0.032);
      c.bezierCurveTo(
        -4,
        side * 2 + j * 0.032,
        2,
        side * 5 + j * 0.032,
        X,
        side * 4 + j * 0.032,
      );
      c.stroke();
    }
  }
  for (let i = 0; i < 250; i++) {
    let x = (rnd() - 0.5) * width * 1.35,
      z = (rnd() - 0.5) * height * 1.42;
    c.beginPath();
    c.moveTo(x, z);
    const d = rnd() - 0.5;
    for (let j = 0; j < 14; j++)
      c.lineTo((x += rnd() * 0.45), (z += d + (rnd() - 0.5) * 0.59));
    c.lineWidth = 0.012 + rnd() * 0.029;
    c.strokeStyle = "#231e20a5";
    c.stroke();
  }
  c.restore();
  const im = c.getImageData(0, 0, n, n),
    a = im.data;
  for (let i = 0; i < a.length; i += 4) {
    const v = (rnd() - 0.5) * 44;
    for (let j = 0; j < 3; j++)
      a[i + j] = Math.min(a[i + j], rnd() > 0.91 ? 65 : 255) + v;
  }
  c.putImageData(im, 0, 0);
}

export function avenue({
  scene,
  X,
  Z,
  walls,
  features,
  box,
  cyl,
  mesh,
  mat,
  lit,
  steel,
  brass,
  dark,
  lamp,
  rnd,
  texture,
  wear,
  ignite,
}) {
  const concrete = mat(0x746f6a, 0.06),
    ash = mat(0x38383e, 0.09),
    oxide = mat(0x8c4431, 0.35);
  const teal = lit(0x6df4fb),
    orange = lit(0xff6833);
  for (const m of [concrete, ash, oxide]) {
    m.map = wear;
    m.bumpMap = wear;
    m.bumpScale = 0.095;
  }
  function span(a, b, r, m) {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b);
    const o = box(
      ...p.clone().lerp(q, 0.5).toArray(),
      r,
      p.distanceTo(q),
      r,
      m,
    );
    o.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      q.sub(p).normalize(),
    );
  }
  function ruin(x, z, a, b, levels, front) {
    const h = 1.43,
      wall = front * (b - 0.14);
    // Broken floor plates taper into exposed columns, with diagonal shear braces.
    for (let j = 0; j < levels; j++) {
      const y = j * h,
        cut = (j / levels) ** 2;
      const w = 2 * a * (1 - cut * 0.6),
        cx = x + front * (2 * a - w) * 0.5;
      box(cx, y + 0.15, z, w, 0.25, b * 2, concrete);
      box(cx, y + 0.82, z - wall, w, 1.3, 0.27, ash);
      for (let k = -1; k <= 1; k += 0.5) {
        const dx = cx + k * (w / 2 - 0.14);
        if (j === levels - 1 && rnd() < 0.4) {
          for (let r = 0; r < 3; r++)
            span(
              [dx + r * 0.056, y, z + wall],
              [dx + r * 0.056 - 0.21 * rnd(), y + 0.42 + rnd(), z + wall],
              0.027,
              oxide,
            );
          continue;
        }
        box(dx, y + 0.77, z + wall, 0.19, 1.44, 0.21, k ? steel : concrete);
        if (k < 1 && rnd() > 0.42)
          box(
            dx + w * 0.125,
            y + 0.85,
            z + wall - 0.1 * front,
            w * 0.23,
            0.83,
            0.06,
            rnd() > 0.81 ? lamp : dark,
          );
      }
      for (const k of [-1, 1])
        box(
          cx + k * (w / 2 - 0.08),
          y + 0.77,
          z - wall,
          0.23,
          1.48,
          0.31,
          concrete,
        );
      if (j % 2 === 0)
        span(
          [cx - w * 0.46, y + 0.24, z + wall],
          [cx - w * 0.15, y + 1.48, z + wall],
          0.09,
          oxide,
        );
      if (j < levels - 1) box(cx, y + 1.3, z + wall, w, 0.26, 0.34, ash);
    }
    for (let i = 0; i < 24; i++) {
      const l = 0.14 + rnd() * 0.37;
      const chunk = mesh(
        new T.DodecahedronGeometry(l),
        i % 2 ? concrete : ash,
        x + (rnd() - 0.5) * a * 1.9,
        l * 0.37,
        z + (rnd() - 0.5) * b * 2,
        null,
      );
      chunk.rotation.set(rnd(), rnd(), rnd());
      chunk.scale.y = 0.52;
    }
  }
  const signs = ["VACANCY", "Nº 69", "OXYGEN", "NO REFUNDS"];
  const boards = signs.map((s, i) => {
    const t = texture(512, (c, n) => {
      c.fillStyle = "#141723";
      c.fillRect(0, 0, n, n);
      c.strokeStyle = c.fillStyle = i % 2 ? "#ff9653" : "#54ffec";
      c.lineWidth = 12;
      c.strokeRect(10, 12, 492, 488);
      c.font = "900 82px Arial";
      c.textAlign = "center";
      c.scale(1, 3.95);
      c.fillText(s, 256, 94, 460);
    });
    return new T.MeshBasicMaterial({ map: t });
  });
  for (const s of [-1, 1]) {
    let shop = s < 0 ? 0 : 2;
    for (let j = -X - 6; j < X + 7; j += 6.4) {
      const x = j + 1.2,
        z = s * (Z + 5.5 + rnd() * 2.6),
        face = -s;
      const floors =
        s === 1 ? 1 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 7);
      ruin(x, z, 2.9, 2.15, floors, face);
      const sign = mesh(
        new T.PlaneGeometry(3.55, 0.83),
        boards[shop++ % boards.length],
        x,
        1.29,
        z + face * 2.34,
        null,
      );
      if (s > 0) sign.rotation.y = Math.PI;
      box(x, 1.29, z + face * 2.27, 3.68, 0.94, 0.115, dark);
      for (const offset of [-1.45, 1.45])
        box(x + offset, 1.24, z + face * 2.08, 0.1, 0.12, 0.46, steel);
      if (floors >= 4 && rnd() > 0.45) ignite(x, 1.43 * (floors - 1) + 0.27, z);
      for (let k = 0; k < 4; k++) {
        const beam = box(
          x + 2.6 * (rnd() - 0.5),
          0.4 + rnd() * 0.34,
          s * (Z + 1.78 + rnd()),
          0.55,
          0.51,
          2.36,
          concrete,
        );
        beam.rotation.set(rnd() * 0.7, rnd() - 0.5, rnd());
      }
    }
    for (let x = -X + 1; x < X; x += 5.7) {
      const z = s * (Z + 0.67);
      cyl(x, 1.79, z, 0.063, 3.64, steel);
      cyl(x, 0.48, z, 0.14, 0.96, dark);
      span([x, 3.46, z], [x + 0.38, 3.86, z - s * 0.87], 0.099, steel);
      box(x + 0.38, 3.8, z - s * 0.87, 0.52, 0.102, 0.29, teal);
      if (x + 5.7 < X)
        mesh(
          new T.TubeGeometry(
            new T.CatmullRomCurve3(
              [
                [x, 3.27, z],
                [x + 2.8, 2.64, z],
                [x + 5.7, 3.27, z],
              ].map((a) => new T.Vector3(...a)),
            ),
            14,
            0.022,
            5,
          ),
          dark,
          0,
          0,
          0,
          null,
        );
    }
    // Distant art-deco slabs. Leave a clear avenue along the X axis.
    for (let j = 0; j < 30; j++) {
      const x = (j - 15) * 5.4,
        z = s * (Z + 21 + 12 * rnd()),
        h = 8 + rnd() * 29;
      const w = 3.7 + rnd() * 2;
      box(x, h * 0.5 - 1, z, w, h + 2, 5, ash);
      box(x, h + 0.7, z, w * 0.68, 1.5, 3.6, steel);
      cyl(x, h + 2.4, z, 0.056, 3.2, dark);
      cyl(x, h + 4, z, 0.109, 0.18, orange);
      for (const dir of [-1, 1])
        box(x + dir * w * 0.41, h / 2, z - s * 2.55, 0.16, h + 0.6, 0.2, steel);
      for (let y = 1.5; y < h - 1; y += 1.34) {
        box(x, y, z - s * 2.51, w * 0.76, 0.63, 0.08, dark);
        for (let i = -2; i <= 2; i++)
          if (rnd() > 0.69)
            box(
              x + i * w * 0.145,
              y,
              z - s * 2.57,
              w * 0.11,
              0.34,
              0.09,
              rnd() > 0.55 ? teal : lamp,
            );
      }
    }
  }
  walls.forEach(([x, z, a, b], i) => {
    if (features[i] === "wreck") return;
    if (a === b) {
      ruin(x, z, a, b, 2, z < 0 ? 1 : -1);
      return;
    }
    const along = a > b,
      span = Math.max(a, b),
      depth = Math.min(a, b);
    box(x, 0.53, z, 2 * a, 1.05, 2 * b, concrete);
    box(x, 1.07, z, 2 * a + 0.08, 0.12, 2 * b + 0.08, dark);
    for (let j = -span + 0.16; j < span; j += 0.36) {
      for (const d of [-1, 1]) {
        const o = box(
          x + (along ? j : d * depth),
          0.78,
          z + (along ? d * depth : j),
          along ? 0.18 : 0.06,
          0.46,
          along ? 0.06 : 0.18,
          brass,
        );
        if (along) o.rotation.z = -0.35;
        else o.rotation.x = 0.35;
      }
    }
    for (let j = 0; j < 17; j++) {
      const o = box(
        x + (rnd() - 0.5) * a * 1.68,
        1.12 + rnd() * 0.23,
        z + (rnd() - 0.5) * b * 1.68,
        0.42,
        0.29,
        0.62,
        j % 2 ? ash : concrete,
      );
      o.rotation.set(rnd(), rnd(), rnd());
    }
  });
  return { light: concrete, rock: ash };
}
