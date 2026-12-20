import * as T from "three";

// All hardscape is collected into the terrain material batches.
export function buildFoundry({
  X,
  Z,
  walls,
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
}) {
  const amber = mat(0xc17b28),
    oxide = mat(0x843f30),
    blue = mat(0x405763),
    white = lit(0xffdf9c),
    signal = lit(0xf94523);
  for (const m of [amber, oxide, blue]) m.map = wear;
  const Y = new T.Vector3(0, 1, 0);
  function girder(a, b, w, m, d = w) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const o = box(
      ...start.clone().lerp(end, 0.5).toArray(),
      w,
      start.distanceTo(end),
      d,
      m,
    );
    o.quaternion.setFromUnitVectors(Y, end.sub(start).normalize());
  }
  function wire(points, width, m = dark) {
    mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        24,
        width,
        6,
      ),
      m,
      0,
      0,
      0,
      null,
    );
  }
  // Moored platform with reinforced perimeter, service gratings and signal lamps.
  for (const s of [-1, 1]) {
    for (let i = 1 - X; i < X; i += 2) {
      box(i, -0.54, s * (Z + 0.04), 1.95, 0.91, 0.14, steel);
      box(i, -0.56, s * (Z + 0.13), 1.74, 0.65, 0.09, dark);
      for (let j = 0; j < 4; j++)
        box(i, -0.32 - j * 0.15, s * (Z + 0.19), 1.54, 0.054, 0.08, steel);
      box(i, 0.018, s * (Z - 0.26), 1.95, 0.052, 0.29, dark);
      for (let k = -4; k <= 4; k++)
        box(
          i + k * 0.209,
          0.054,
          s * (Z - 0.26),
          0.102,
          0.022,
          0.277,
          amber,
        ).rotation.y = -0.44;
      if (i % 4 === 0) {
        box(i, 0.1, s * (Z + 0.1), 0.77, 0.203, 0.46, steel);
        box(i, 0.21, s * (Z + 0.1), 0.49, 0.029, 0.2, white);
        box(i, -0.52, s * (Z + 0.25), 0.47, 1.15, 0.26, oxide);
      }
    }
    for (let i = 1 - Z; i < Z; i += 2) {
      box((X - 0.26) * s, 0.029, i, 0.32, 0.061, 1.96, dark);
      for (let k = -5; k <= 5; k++)
        box(s * (X - 0.26), 0.065, i + k * 0.16, 0.31, 0.032, 0.068, steel);
      if (i % 4 === 0) {
        box(s * (X + 1.51), -0.51, i, 3.11, 1.28, 0.48, steel);
        box(s * (X + 1.51), 0.16, i, 3.06, 0.084, 0.41, amber);
        for (let j = -1; j <= 1; j++)
          cyl(s * (X + 1.51) + j, 0.224, i, 0.093, 0.05, dark);
      }
    }
    for (let i = 0; i < 3; i++) {
      let x = s * (X + 0.6 + i * 0.98);
      wire(
        [
          [x, -0.37, Z + 0.9],
          [x, -0.44, Z + 1.69],
          [x, -1.1, Z + 2.16],
          [x, -2.2, Z + 2.18],
        ],
        0.399,
        rust,
      );
    }
    // Low service bridge below the firing deck.
    for (const side of [-1, 1]) {
      const z = s * (side === 1 ? Z + 2.7 : Z + 1.08);
      box(0, -0.65, z, X * 2, 0.41, 0.22, steel);
      box(0, 0.13, z, X * 2, 0.055, 0.06, amber);
      box(0, -0.19, z, X * 2, 0.04, 0.05, rust);
      for (let x = -X; x <= X; x += 1.5)
        box(x, -0.16, z, 0.077, 0.75, 0.077, amber);
    }
    for (let j = 1 - X * 5; j < X * 5; j++)
      box(j * 0.2, -0.492, s * (Z + 1.89), 0.151, 0.116, 1.67, steel);
  }
  // Relay housings and bulkheads share exact footprints with server cover.
  for (const [x, z, a, b] of walls) {
    if (a === b) {
      for (let j = 0; j < 4; j++) {
        const angle = (j * Math.PI) / 2;
        function face(u, y, v, w, h, d, m) {
          const o = box(
            x + u * Math.cos(angle) + v * Math.sin(angle),
            y,
            z + v * Math.cos(angle) - u * Math.sin(angle),
            w,
            h,
            d,
            m,
          );
          o.rotation.y = angle;
        }
        face(0, 1.41, 1.035, 1.37, 1.66, 0.115, blue);
        face(0, 1.36, 1.107, 1.19, 1.26, 0.047, dark);
        for (let k = 0; k < 7; k++)
          face(
            0,
            0.86 + k * 0.16,
            1.147,
            1.134,
            0.075,
            0.085,
            k === 4 ? lamp : steel,
          );
        face(0, 2.115, 1.117, 0.52, 0.104, 0.055, white);
      }
      for (let i = 0; i < 12; i++) {
        const t = (i * Math.PI) / 6;
        box(
          x + 0.794 * Math.sin(t),
          2.601,
          z + 0.794 * Math.cos(t),
          0.189,
          0.24,
          0.172,
          brass,
        ).rotation.y = t;
      }
      continue;
    }
    const wide = a > b,
      L = Math.max(a, b),
      D = Math.min(a, b);
    function panel(s, u, y, v, w, h, d, m) {
      return box(
        x + (wide ? u : s * v),
        y,
        z + (wide ? s * v : u),
        wide ? w : d,
        h,
        wide ? d : w,
        m,
      );
    }
    for (let s of [-1, 1]) {
      panel(s, 0, 1.49, D + 0.031, L * 2 - 0.61, 1.64, 0.11, blue);
      for (let k = -2; k <= 2; k++) {
        let u = L * k * 0.319;
        panel(s, u, 1.56, D + 0.107, 0.285 * L, 1.28, 0.069, steel);
        panel(s, u, 1.56, D + 0.15, 0.237 * L, 1.1, 0.041, dark);
        for (let j = 0; j < 6; j++)
          panel(
            s,
            u,
            1.12 + j * 0.17,
            D + 0.188,
            0.201 * L,
            0.103,
            0.05,
            k === 0 ? rust : blue,
          );
        panel(
          s,
          u,
          2.14,
          D + 0.205,
          0.23,
          0.053,
          0.059,
          k === 0 ? white : brass,
        );
        for (let sign of [-1, 1])
          panel(
            s,
            u + sign * 0.093 * L,
            0.986,
            D + 0.182,
            0.045,
            0.045,
            0.044,
            brass,
          );
      }
      panel(s, 0, 0.714, D + 0.114, 2 * L - 0.62, 0.342, 0.147, dark);
      for (let i = -4; i <= 4; i++) {
        const o = panel(
          s,
          i * 0.16 * L,
          0.715,
          D + 0.195,
          0.14,
          0.302,
          0.02,
          amber,
        );
        if (wide) o.rotation.z = -0.48;
        else o.rotation.x = 0.48;
      }
      for (let j = -1; j <= 1; j++) {
        panel(s, 0, 1.25 + j * 0.41, D + 0.218, L * 1.79, 0.041, 0.053, steel);
      }
      for (let i = 0; i < 6; i++)
        panel(
          s,
          s * (L + 0.038),
          0.824 + i * 0.22,
          0,
          0.087,
          0.16,
          0.86,
          i === 5 ? oxide : steel,
        );
      panel(s, s * (L + 0.086), 1.936, 0, 0.049, 0.076, 0.57, white);
    }
    for (let i = -6; i <= 6; i++)
      panel(1, i * 0.118 * L, 2.463, 0, 0.077, 0.081, 0.91, blue);
  }
  // Crane spans, trolley, suspended hook and structural stays.
  for (const s of [-1, 1]) {
    const x = s * 12,
      z = s === 1 ? -Z - 5 : Z + 19;
    cyl(x, 0, z, 1.96, 4, steel);
    cyl(x, 2, z, 1.99, 0.3, amber);
    for (let k of [-1, 1])
      for (let d of [-1, 1]) {
        girder(
          [x + k * 1.1, 2, z + d * 0.88],
          [x + k * 0.46, 8, z + d * 0.46],
          0.286,
          oxide,
        );
        girder(
          [x + k * 1.1, 2, z + d * 0.88],
          [x - k * 0.55, 7.8, z + d * 0.46],
          0.117,
          amber,
        );
      }
    box(x, 8, z, 2.43, 0.45, 2.4, steel);
    box(x, 8.68, z, 1.75, 1.17, 1.8, amber);
    box(x, 8.81, z, 1.83, 0.5, 1.85, dark);
    const start = x + s * 3,
      end = x - s * 9;
    for (let d of [-1, 1]) {
      const Z = z + d * 0.49;
      for (let y of [9.41, 10.35])
        box(x - s * 3, y, Z, 12.24, 0.141, 0.146, amber);
      for (let j = 0; j < 12; j++) {
        girder(
          [start - j * s, 9.41 + (j % 2) * 0.94, Z],
          [start - (j + 1) * s, 10.35 - (j % 2) * 0.94, Z],
          0.111,
          amber,
        );
      }
      girder([x, 12.54, Z], [end, 10.35, Z], 0.047, dark);
      girder([x, 12.54, Z], [start, 10.35, Z], 0.047, dark);
      box(x, 11.23, Z, 0.14, 2.69, 0.14, oxide);
      box(x, 12.65, Z, 0.18, 0.19, 0.18, signal);
    }
    box(start - s, 9.05, z, 2, 1.61, 1.54, steel);
    const trolley = end + s * 1.61;
    box(trolley, 9.32, z, 1.24, 0.42, 1.26, rust);
    for (let d of [-1, 1])
      box(trolley + d * 0.2, 7.02, z, 0.042, 4.57, 0.042, dark);
    box(trolley, 4.8, z, 0.75, 0.49, 0.54, amber);
    wire(
      [
        [trolley, 4.55, z],
        [trolley - 0.23, 4.18, z],
        [trolley + 0.14, 4.04, z],
        [trolley + 0.24, 4.31, z],
      ],
      0.076,
    );
  }
  // The main deck ties into the refinery quays via parallel service
  // causeways. Support frames continue down past the trough of the waves.
  for (const s of [-1, 1]) {
    const edge = s * (X + 8);
    box(edge, -1.17, 0, 10, 2.1, 2 * Z + 19, stone);
    for (let i = -Z - 8; i <= Z + 9; i += 2.5) {
      box(edge - s * 5, -0.55, i, 0.29, 1.83, 0.46, steel);
      box(edge - s * 5, 0.33, i, 0.39, 0.13, 0.54, amber);
      box(edge - s * 5, 0.42, i, 0.18, 0.06, 0.38, white);
    }
    for (const j of [-1, 1]) {
      const z = j * (Z + 1.89);
      box(s * (X + 1.65), -0.51, z, 3.5, 0.25, 1.54, steel);
      for (const k of [-1, 1])
        box(s * (X + 1.65), -0.12, z + 0.76 * k, 3.45, 0.06, 0.077, amber);
      for (let x = -X; x <= X; x += 4) {
        const y = -1.23;
        cyl(x, y, z, 0.36, 2.27, dark);
        cyl(x, -0.68, z, 0.48, 0.21, rust);
      }
    }
  }
  // Peripheral refinery tanks with ribbed shells and narrow catwalks.
  for (let s of [-1, 1])
    for (let j = 0; j < 5; j++) {
      const x = s * (X + 6 + rnd() * 3),
        z = j * 7 - 14,
        h = 3 + rnd() * 6;
      cyl(x, h * 0.5 - 1, z, 2.35, h + 2, blue);
      for (let k = 0; k <= 5; k++) cyl(x, (h * k) / 5, z, 2.434, 0.138, steel);
      cyl(x, h - 0.71, z, 2.84, 0.15, oxide);
      for (let k = 0; k < 24; k++) {
        const angle = (k * Math.PI) / 12,
          dx = Math.cos(angle),
          dz = Math.sin(angle);
        box(x + 2.74 * dx, h - 0.34, z + 2.74 * dz, 0.06, 0.741, 0.06, brass);
        box(
          x + 2.74 * dx,
          h,
          z + 2.74 * dz,
          0.084,
          0.073,
          0.741,
          amber,
        ).rotation.y = -angle;
      }
      cyl(x, h + 0.11, z, 1.92, 0.2, dark);
      cyl(x, h + 0.24, z, 1.52, 0.127, steel);
      for (let k = 0; k < 3; k++) {
        const X = x - s * (1.53 + k * 0.33);
        wire(
          [
            [X, h + 0.24, z],
            [X, h + 0.71, z],
            [X, h + 0.99, z + 0.67],
            [X, h + 0.99, z + 3.19],
            [X, h + 0.49, z + 3.57],
            [X, -1.25, z + 3.57],
          ],
          0.135,
          rust,
        );
      }
    }
}
