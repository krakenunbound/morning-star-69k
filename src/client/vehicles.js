import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// The hull, traversing turret and recoil slide each have a separate pivot.
export function vehicle(team, wear, wreck = false) {
  const hull = new T.Group(),
    turret = new T.Group(),
    slide = new T.Group();
  hull.add(turret);
  turret.add(slide);
  turret.position.y = 0.91;
  slide.position.set(0, 0.3, 0.54);
  const paint = wreck ? 0x663925 : team ? 0xaa3218 : 0x1f5597,
    trim = wreck ? 0x392d26 : team ? 0xf3aa21 : 0xe3d6aa,
    iron = 0x46505a,
    black = 0x191c20,
    steel = 0x899295,
    light = team ? 0xff682b : 0x65ecff;
  const parts = new Map();
  function part(parent, geo, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    geo.rotateX(rx);
    geo.rotateY(ry);
    geo.rotateZ(rz);
    geo.translate(x, y, z);
    const rgb = new Float32Array(geo.attributes.position.count * 3),
      c = new T.Color(color);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    geo.setAttribute("color", new T.BufferAttribute(rgb, 3));
    if (!parts.has(parent)) parts.set(parent, []);
    parts.get(parent).push(geo.index ? geo.toNonIndexed() : geo);
  }
  const box = (p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) =>
    part(p, new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  const cyl = (p, c, x, y, z, r, h, rx = 0, rz = 0) =>
    part(p, new T.CylinderGeometry(r, r, h, 14), c, x, y, z, rx, 0, rz);
  part(
    hull,
    new RoundedBoxGeometry(1.65, 0.68, 2.38, 2, 0.13),
    paint,
    0,
    0.54,
    0,
  );
  box(hull, iron, 0, 0.36, 1.16, 1.54, 0.29, 0.19);
  box(hull, paint, 0, 0.72, 1.07, 1.62, 0.24, 0.53, -0.62);
  for (const s of [-1, 1]) {
    const x = s * 0.884;
    box(hull, black, x, 0.405, 0, 0.51, 0.68, 2.47);
    for (let j = -2; j <= 2; j++) {
      const z = j * 0.458;
      cyl(hull, iron, x, 0.37, z, 0.235, 0.57, 0, Math.PI / 2);
      cyl(hull, black, s * 1.18, 0.37, z, 0.16, 0.04, 0, Math.PI / 2);
      cyl(hull, trim, s * 1.21, 0.37, z, 0.072, 0.05, 0, Math.PI / 2);
    }
    for (let j = 0; j < 16; j++)
      for (const y of [0.09, 0.72])
        box(hull, iron, x, y, (j - 7.5) * 0.159, 0.57, 0.087, 0.127);
    for (const end of [-1, 1])
      for (let j = -2; j <= 2; j++)
        box(hull, iron, x, 0.41 + j * 0.135, end * 1.24, 0.55, 0.11, 0.089);
    for (let j = -1; j <= 1; j++) {
      box(
        hull,
        j === 0 && team ? trim : paint,
        x,
        0.785,
        j * 0.81,
        0.61,
        0.22,
        0.78,
      );
      box(hull, black, s * 1.19, 0.74, j * 0.81, 0.035, 0.065, 0.62);
      for (const k of [-1, 1])
        cyl(
          hull,
          steel,
          s * 1.206,
          0.8,
          j * 0.81 + k * 0.28,
          0.035,
          0.045,
          0,
          Math.PI / 2,
        );
    }
    // Raised track guards, recovery hooks and unit markings.
    for (let k = 0; k < 3; k++) {
      box(
        hull,
        trim,
        x,
        0.905,
        0.58 + 0.102 * k,
        0.54,
        0.018,
        0.049,
        0,
        team ? 0.22 : 0,
      );
      box(hull, iron, x, 0.913, -0.95 + 0.12 * k, 0.44, 0.039, 0.062);
    }
    part(
      hull,
      new T.TorusGeometry(0.084, 0.023, 6, 14),
      steel,
      s * 0.54,
      0.41,
      1.32,
    );
    box(hull, iron, x, 0.78, 1.237, 0.405, 0.216, 0.09);
    box(hull, black, x, 0.76, 1.21, 0.36, 0.17, 0.087);
    box(hull, wreck ? black : light, x, 0.76, 1.296, 0.24, 0.082, 0.027);
    cyl(hull, iron, s * 0.56, 1, -1, 0.111, team ? 0.93 : 0.52);
    cyl(hull, black, s * 0.56, team ? 1.48 : 1.27, -1, 0.08, 0.045);
    for (let j = 0; j < 6; j++)
      box(hull, black, s * 0.28, 0.89, -0.68 - j * 0.085, 0.41, 0.025, 0.049);
    if (team)
      for (let j = 0; j < 4; j++)
        part(
          hull,
          new T.ConeGeometry(0.095, 0.42, 4),
          trim,
          s * (0.11 + 0.19 * j),
          0.53,
          1.36,
          Math.PI * 0.42,
        );
  }
  cyl(hull, black, 0, 0.93, 0, 0.68, 0.19);
  part(
    turret,
    new T.CylinderGeometry(0.58, 0.78, 0.57, team ? 6 : 8),
    paint,
    0,
    0.32,
    0,
    0,
    0.39,
  );
  cyl(turret, iron, 0, 0.65, -0.08, 0.34, 0.09);
  cyl(turret, paint, 0, 0.72, -0.08, 0.286, 0.07);
  box(turret, trim, 0, 0.77, -0.08, 0.32, 0.04, 0.065);
  cyl(turret, black, -0.43, 0.98, -0.32, 0.021, 1.07);
  box(turret, black, 0.36, 0.5, 0.49, 0.23, 0.14, 0.14);
  box(turret, wreck ? black : light, 0.36, 0.5, 0.57, 0.15, 0.065, 0.018);
  for (const x of team ? [-0.19, 0.19] : [0]) {
    cyl(slide, iron, x, 0, 0.19, 0.195, 0.51, Math.PI / 2);
    cyl(slide, black, x, 0, 0.79, 0.115, 1.02, Math.PI / 2);
    for (const z of [0.46, 0.62, 1.07])
      cyl(slide, trim, x, 0, z, 0.136, 0.073, Math.PI / 2);
    cyl(slide, iron, x, 0, 1.28, 0.171, 0.35, Math.PI / 2);
    cyl(slide, black, x, 0, 1.462, 0.11, 0.02, Math.PI / 2);
  }
  for (const sign of [-1, 1]) {
    if (team) {
      const u = sign * 0.82;
      box(
        hull,
        iron,
        u,
        1.03,
        -0.56,
        0.43,
        0.46,
        0.86,
        0.08,
        sign * 0.19,
        0.08,
      );
      for (let j = 0; j < 3; j++) {
        cyl(
          hull,
          black,
          u + sign * 0.037 * j,
          1.32 + j * 0.12,
          -0.69 + 0.224 * j,
          0.089,
          0.58,
        );
        cyl(
          hull,
          steel,
          u + sign * 0.037 * j,
          1.57 + j * 0.12,
          -0.69 + 0.224 * j,
          0.105,
          0.077,
        );
        part(
          turret,
          new T.ConeGeometry(0.101, 0.346, 5),
          trim,
          0.45 * sign,
          0.7,
          -0.25 + j * 0.24,
          0,
          0,
          -sign * 0.37,
        );
      }
      for (let j = 0; j < 5; j++)
        box(
          hull,
          j % 2 ? trim : black,
          sign * (0.06 + j * 0.123),
          0.75,
          1.235,
          0.11,
          0.102,
          0.035,
          -0.6,
        );
    } else {
      box(
        turret,
        paint,
        sign * 0.61,
        0.32,
        0,
        0.27,
        0.42,
        0.71,
        0,
        0,
        -sign * 0.18,
      );
      for (let j = 0; j < 3; j++)
        box(
          turret,
          trim,
          sign * 0.76,
          0.32,
          -0.16 + j * 0.142,
          0.025,
          0.176,
          0.056,
          0.19,
          0,
          -sign * 0.18,
        );
      box(hull, steel, sign * 0.42, 0.75, 1.207, 0.132, 0.05, 0.36, -0.62);
      for (let j = 0; j < 4; j++)
        cyl(
          hull,
          steel,
          sign * (0.18 + j * 0.106),
          0.427,
          1.268,
          0.027,
          0.036,
          Math.PI / 2,
        );
    }
  }
  for (const [parent, pieces] of parts) {
    const o = new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({
        vertexColors: true,
        map: wear,
        roughness: 0.64,
        metalness: 0.36,
      }),
    );
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
  }
  if (wreck) {
    turret.rotation.set(0.34, 2.25, -0.31);
    turret.position.x = 0.17;
  }
  hull.userData.drive = (t, kick, moving) => {
    turret.rotation.y = 0.26 * Math.sin(t * 0.62 + team) * (1 - kick);
    slide.position.z = 0.54 - kick * 0.28;
    hull.rotation.x = 0.013 * Math.sin(t * 34) * moving - 0.045 * kick;
  };
  return hull;
}
