import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Local Y is up, muzzle along +Z. Bake around the waist and helmet pivots.
export function armoredInfantry(index, wear) {
  const captain = index === 0,
    heavy = index === 1,
    marksman = index === 2;
  const blue = 0x1853af,
    cobalt = 0x327be0,
    shade = 0x112f64,
    gold = 0xeab05a,
    ivory = 0xe4decb,
    black = 0x111927,
    iron = 0x485666,
    silver = 0x9ba8ac,
    red = 0xae2534,
    glow = 0xff492b;
  const shell = captain ? ivory : heavy ? red : blue,
    trim = index === 3 ? ivory : gold;
  const root = new T.Group(),
    v = (...a) => new T.Vector3(...a);
  function part(p, g, c, x, y, z) {
    const m = new T.Mesh(g);
    m.position.set(x, y, z);
    m.userData.c = c;
    p.add(m);
    return m;
  }
  const block = (p, c, x, y, z, w, h, d, r = 0.018) =>
    part(p, new RoundedBoxGeometry(w, h, d, 1, r), c, x, y, z);
  function oval(p, c, x, y, z, w, h, d) {
    const o = part(p, new T.SphereGeometry(1, 24, 16), c, x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  function rod(p, c, a, b, r, r2 = r, n = 16) {
    const delta = b.clone().sub(a);
    const o = part(
      p,
      new T.CylinderGeometry(r2, r, delta.length(), n),
      c,
      ...a.clone().lerp(b, 0.5).toArray(),
    );
    o.quaternion.setFromUnitVectors(v(0, 1, 0), delta.normalize());
    return o;
  }
  function cable(p, c, points, r) {
    part(
      p,
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 18, r, 8),
      c,
      0,
      0,
      0,
    );
  }
  function group(p, x, y, z) {
    const o = new T.Group();
    p.add(o);
    o.position.set(x, y, z);
    return o;
  }
  // Foot stance, articulated legs and flared greaves.
  for (const s of [-1, 1]) {
    const spread = heavy ? 0.45 : 0.37;
    const z = s * [0.15, -0.09, 0.22, -0.2][index];
    const foot = group(root, s * spread, 0, z);
    foot.rotation.y = s * 0.24;
    block(foot, black, 0, 0.058, 0.065, 0.415, 0.116, 0.63, 0.049);
    block(foot, blue, 0, 0.164, 0.067, 0.404, 0.22, 0.61, 0.082);
    block(foot, shade, 0, 0.153, 0.296, 0.405, 0.147, 0.17, 0.042);
    for (let i = -2; i <= 2; i++)
      block(foot, iron, i * 0.073, 0.059, 0.38, 0.046, 0.088, 0.021, 0.005);
    const knee = v(s * (spread + 0.018), 0.685, z + 0.091),
      ankle = v(s * spread, 0.17, z - 0.05),
      hip = v(s * 0.2, 1.1, 0);
    rod(root, black, ankle, knee, 0.169);
    rod(root, blue, ankle.clone().lerp(knee, 0.1), knee, 0.235, 0.18, 24);
    rod(
      root,
      trim,
      ankle.clone().lerp(knee, 0.13),
      ankle.clone().lerp(knee, 0.19),
      0.238,
      0.231,
    );
    block(foot, cobalt, 0, 0.428, 0.2, 0.132, 0.391, 0.06, 0.025).rotation.x =
      0.12;
    rod(root, black, knee, hip, 0.165);
    rod(root, shade, knee.clone().lerp(hip, 0.16), hip, 0.195, 0.221);
    rod(
      root,
      blue,
      knee.clone().lerp(hip, 0.25),
      hip.clone().lerp(knee, 0.12),
      0.201,
      0.225,
    );
    oval(root, black, knee.x, knee.y, knee.z, 0.21, 0.186, 0.18);
    block(
      root,
      s === 1 && captain ? ivory : blue,
      knee.x,
      0.692,
      knee.z + 0.137,
      0.345,
      0.31,
      0.189,
      0.079,
    ).rotation.x = -0.14;
    block(root, trim, knee.x, 0.73, knee.z + 0.236, 0.205, 0.031, 0.019, 0.004);
    for (let f of [-1, 1])
      oval(
        root,
        silver,
        knee.x + f * 0.12,
        0.66,
        knee.z + 0.228,
        0.02,
        0.02,
        0.016,
      );
  }
  oval(root, black, 0, 1.1, 0, 0.435, 0.23, 0.29);
  for (let i = 0; i < 4; i++)
    block(
      root,
      i % 2 ? iron : shade,
      0,
      1.16 + i * 0.084,
      0,
      0.677 + i * 0.035,
      0.113,
      0.553,
      0.046,
    );
  block(root, black, 0, 1.16, 0, 0.87, 0.161, 0.62, 0.045);
  block(root, gold, 0, 1.164, 0.326, 0.254, 0.158, 0.063);
  block(root, shade, 0, 1.164, 0.36, 0.173, 0.094, 0.022);
  for (let s of [-1, 1]) {
    block(
      root,
      blue,
      s * 0.399,
      1.035,
      0.087,
      0.19,
      0.31,
      0.42,
      0.052,
    ).rotation.z = s * 0.22;
    block(root, 0x513831, s * 0.286, 1.148, 0.306, 0.176, 0.208, 0.145);
    block(root, 0x895e3d, s * 0.286, 1.202, 0.376, 0.185, 0.075, 0.043);
    oval(root, gold, s * 0.286, 1.2, 0.402, 0.02, 0.02, 0.012);
  }
  const torso = group(root, 0, 1.34, 0);
  torso.rotation.y = [-0.13, 0.06, 0.24, -0.24][index];
  oval(torso, shade, 0, 0.29, 0, 0.56, 0.444, 0.364);
  block(torso, blue, 0, 0.32, 0, 1.02, 0.577, 0.72, 0.153);
  rod(torso, gold, v(0, 0.554, 0), v(0, 0.64, 0), 0.356, 0.33, 32);
  rod(torso, black, v(0, 0.62, 0), v(0, 0.702, 0), 0.294, 0.282, 32);
  // Split chevron cuirass.
  for (let s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      block(
        torso,
        j === 0 ? gold : trim,
        s * (0.206 - j * 0.026),
        0.418 - j * 0.061,
        0.367,
        0.372 - j * 0.051,
        0.041,
        0.043,
        0.01,
      ).rotation.z = s * 0.25;
    }
  }
  block(torso, gold, 0, 0.363, 0.39, 0.15, 0.15, 0.048).rotation.z = 0.785;
  block(torso, red, 0, 0.363, 0.42, 0.089, 0.089, 0.029).rotation.z = 0.785;
  // Rear power plant, heat exchangers, exhaust bells and hose runs.
  block(torso, shade, 0, 0.36, -0.442, 0.7, 0.857, 0.34, 0.082);
  block(torso, blue, 0, 0.46, -0.608, 0.53, 0.534, 0.132, 0.046);
  for (let j = 0; j < 6; j++)
    block(
      torso,
      black,
      0,
      0.289 + j * 0.061,
      -0.679,
      0.381,
      0.036,
      0.028,
      0.004,
    );
  for (let s of [-1, 1]) {
    rod(
      torso,
      iron,
      v(s * 0.24, 0.598, -0.445),
      v(s * 0.54, 0.729, -0.446),
      0.112,
    );
    oval(torso, blue, s * 0.493, 0.714, -0.45, 0.167, 0.171, 0.174);
    rod(
      torso,
      gold,
      v(s * 0.493, 0.533, -0.45),
      v(s * 0.493, 0.603, -0.45),
      0.158,
      0.14,
    );
    rod(
      torso,
      black,
      v(s * 0.493, 0.487, -0.45),
      v(s * 0.493, 0.54, -0.45),
      0.123,
    );
    cable(
      torso,
      iron,
      [
        v(s * 0.287, 0.42, -0.51),
        v(s * 0.44, 0.126, -0.45),
        v(s * 0.35, -0.09, -0.194),
      ],
      0.045,
    );
  }
  const head = group(torso, 0, 0.793, 0.106);
  head.rotation.y = -torso.rotation.y * 0.73;
  oval(head, shell, 0, 0.055, -0.03, 0.239, 0.253, 0.245);
  block(head, shell, 0, 0.088, 0.045, 0.431, 0.254, 0.354, 0.092);
  block(head, black, 0, 0.012, 0.187, 0.432, 0.115, 0.12, 0.042);
  block(head, shell, 0, 0.121, 0.206, 0.45, 0.108, 0.107, 0.032);
  block(head, captain ? red : trim, 0, 0.222, 0.006, 0.07, 0.062, 0.398, 0.02);
  block(head, iron, 0, -0.11, 0.204, 0.195, 0.177, 0.165, 0.044);
  for (let j = -2; j <= 2; j++)
    block(head, black, j * 0.032, -0.113, 0.287, 0.018, 0.105, 0.022, 0.005);
  for (let s of [-1, 1]) {
    block(
      head,
      glow,
      s * 0.108,
      0.012,
      0.252,
      0.148,
      0.038,
      0.019,
      0.009,
    ).rotation.z = s * 0.2;
    block(
      head,
      shell,
      s * 0.152,
      -0.082,
      0.161,
      0.117,
      0.142,
      0.167,
      0.031,
    ).rotation.z = -s * 0.31;
    rod(head, shade, v(s * 0.195, 0, 0), v(s * 0.256, 0, 0), 0.101);
    rod(head, trim, v(s * 0.248, 0, 0), v(s * 0.268, 0, 0), 0.066);
    cable(
      head,
      black,
      [
        v(s * 0.09, -0.148, 0.23),
        v(s * 0.212, -0.176, 0.159),
        v(s * 0.222, -0.06, 0.009),
      ],
      0.031,
    );
  }
  // Each grip is a weapon-space anchor shared by the wrist and fingers.
  const gun = group(torso, -0.214, 0.064, 0.644);
  gun.rotation.order = "YXZ";
  gun.rotation.set(
    [0.2, 0.052, -0.046, 0.26][index],
    [0.83, 0.46, 0.35, 1.12][index],
    0,
  );
  const length = heavy ? 1.21 : marksman ? 1.28 : 1.01;
  block(gun, black, 0, 0, 0.16, 0.274, 0.295, length, 0.037);
  block(
    gun,
    heavy ? shade : red,
    0,
    0.032,
    0.15,
    0.292,
    0.183,
    length * 0.88,
    0.028,
  );
  block(gun, iron, 0, 0.157, 0.178, 0.261, 0.047, length, 0.008);
  for (let i = 0; i < 11; i++)
    block(gun, black, 0, 0.187, -0.15 + i * 0.061, 0.246, 0.025, 0.03, 0.004);
  block(gun, black, 0, -0.147, -0.083, 0.148, 0.32, 0.155).rotation.x = 0.16;
  block(gun, iron, 0, -0.242, 0.166, 0.169, 0.324, 0.218).rotation.x = -0.16;
  for (let i = -1; i <= 1; i++)
    block(
      gun,
      black,
      0,
      -0.25,
      0.174 + i * 0.05,
      0.178,
      0.24,
      0.018,
      0.004,
    ).rotation.x = -0.16;
  for (let s of [-1, 1]) {
    block(gun, iron, s * 0.148, 0.045, -0.037, 0.021, 0.125, 0.259);
    for (let j = 0; j < 4; j++)
      block(
        gun,
        black,
        s * 0.146,
        0.045,
        0.34 + 0.054 * j,
        0.02,
        0.112,
        0.031,
        0.006,
      );
    for (let j = 0; j < 3; j++)
      oval(
        gun,
        silver,
        s * 0.162,
        0.045,
        -0.127 + j * 0.09,
        0.011,
        0.022,
        0.022,
      );
  }
  const front = 0.16 + length * 0.5;
  for (let x of heavy ? [-0.094, 0.094] : [0]) {
    const tip = front + (marksman ? 0.45 : 0.235);
    rod(gun, iron, v(x, 0, front - 0.06), v(x, 0, tip), 0.075);
    rod(gun, black, v(x, 0, tip - 0.162), v(x, 0, tip), 0.106);
    rod(gun, silver, v(x, 0, tip - 0.03), v(x, 0, tip + 0.015), 0.111);
    rod(gun, black, v(x, 0, tip + 0.015), v(x, 0, tip + 0.019), 0.078);
  }
  if (marksman || captain) {
    block(gun, iron, 0, 0.205, -0.035, 0.1, 0.12, 0.18);
    rod(gun, black, v(0, 0.277, -0.274), v(0, 0.277, 0.19), 0.079);
    rod(gun, gold, v(0, 0.277, 0.139), v(0, 0.277, 0.2), 0.096);
    rod(gun, glow, v(0, 0.277, 0.201), v(0, 0.277, 0.206), 0.069);
  }
  gun.updateMatrix();
  for (let s of [-1, 1]) {
    const shoulder = v(0.595 * s, 0.394, 0),
      elbow = v(s * 0.71, -0.011, s < 0 ? 0.164 : 0.37);
    const grip = v(s * 0.077, s < 0 ? -0.171 : -0.162, s < 0 ? -0.107 : 0.449);
    const wrist = grip.clone().applyMatrix4(gun.matrix);
    rod(torso, shade, shoulder, elbow, 0.193);
    oval(torso, black, ...elbow.toArray(), 0.168, 0.171, 0.166);
    rod(torso, blue, elbow, wrist, 0.172, 0.153);
    rod(
      torso,
      trim,
      elbow.clone().lerp(wrist, 0.72),
      elbow.clone().lerp(wrist, 0.817),
      0.177,
      0.174,
    );
    block(gun, shade, ...grip.toArray(), 0.214, 0.204, 0.236, 0.043);
    for (let k = 0; k < 4; k++)
      block(
        gun,
        iron,
        s * 0.155,
        grip.y + 0.037,
        grip.z - 0.093 + k * 0.06,
        0.083,
        0.152,
        0.051,
        0.017,
      );
    const pad = group(torso, ...shoulder.toArray());
    pad.rotation.z = -s * 0.13;
    const w = heavy ? 0.412 : 0.36;
    const dome = part(
      pad,
      new T.SphereGeometry(w, 32, 18, 0, Math.PI * 2, 0, 1.86),
      blue,
      0,
      0,
      0,
    );
    dome.scale.set(0.94, 1.08, 1.08);
    const edge = part(
      pad,
      new T.TorusGeometry(w * 0.963, 0.038, 9, 36),
      trim,
      0,
      -w * 0.303,
      0,
    );
    edge.scale.set(0.94, 1.08, 1);
    edge.rotation.x = Math.PI / 2;
    for (let j = -2; j <= 2; j++)
      oval(
        pad,
        gold,
        w * 0.94 * Math.sin(0.52 * j),
        -0.042,
        w * 1.07 * Math.cos(0.52 * j),
        0.021,
        0.021,
        0.021,
      );
    for (let j = 0; j <= index; j++)
      block(
        pad,
        ivory,
        s * w * 0.924,
        0.073,
        (j - index / 2) * 0.056,
        0.021,
        0.115,
        0.031,
        0.005,
      );
  }
  if (captain) {
    rod(torso, iron, v(0.39, 0.59, -0.52), v(0.39, 1.41, -0.52), 0.022);
    oval(torso, glow, 0.39, 1.43, -0.52, 0.044, 0.044, 0.044);
    for (let j = 0; j < 3; j++)
      block(
        torso,
        gold,
        0.61,
        0.62 + j * 0.065,
        0.3,
        0.24,
        0.032,
        0.063,
      ).rotation.z = 0.16;
  } else if (heavy) {
    for (const sign of [-1, 1])
      for (let j = 0; j < 4; j++)
        block(
          torso,
          iron,
          sign * 0.46,
          0.1 + j * 0.115,
          -0.52,
          0.21,
          0.084,
          0.34,
        );
    rod(gun, iron, v(-0.24, -0.19, 0.07), v(0.24, -0.19, 0.07), 0.191);
  } else if (marksman) {
    block(head, shade, 0, 0.1, 0.248, 0.53, 0.14, 0.12);
    rod(head, glow, v(-0.14, 0.1, 0.307), v(-0.14, 0.1, 0.344), 0.054);
    for (let j = 0; j < 5; j++)
      block(
        torso,
        0x637451,
        0.49,
        0.24 + j * 0.076,
        -0.31,
        0.43,
        0.062,
        0.46,
      ).rotation.z = -0.23;
  } else {
    for (const sign of [-1, 1])
      rod(
        torso,
        red,
        v(sign * 0.29, -0.04, -0.68),
        v(sign * 0.29, 0.8, -0.68),
        0.148,
      );
    block(gun, trim, 0, -0.17, 0.68, 0.094, 0.149, 0.41);
  }
  root.updateMatrixWorld(true);
  const batches = Array.from({ length: 6 }, () => []);
  const pivot = new T.Group(),
    neck = new T.Group(),
    result = new T.Group();
  pivot.position.copy(torso.position);
  neck.position
    .copy(head.getWorldPosition(new T.Vector3()))
    .sub(pivot.position);
  result.add(pivot);
  pivot.add(neck);

  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.applyMatrix4(o.matrixWorld),
      color = new T.Color(o.userData.c);
    const rgb = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    geo.setAttribute("color", new T.BufferAttribute(rgb, 3));
    let parent = o.parent;
    while (parent !== root && parent !== torso && parent !== head)
      parent = parent.parent;
    const group = parent === head ? 2 : parent === torso ? 1 : 0;
    if (group) geo.translate(0, -pivot.position.y, 0);
    if (group === 2)
      geo.translate(-neck.position.x, -neck.position.y, -neck.position.z);
    batches[2 * group + +(o.userData.c === glow)].push(
      geo.index ? geo.toNonIndexed() : geo,
    );
  });
  batches.forEach((arr, j) => {
    if (!arr.length) return;
    const i = j % 2;
    const material = i
      ? new T.MeshBasicMaterial({ vertexColors: true })
      : new T.MeshStandardMaterial({
          vertexColors: true,
          metalness: 0.32,
          roughness: 0.43,
          map: wear,
        });
    const piece = new T.Mesh(mergeGeometries(arr), material);
    piece.castShadow = piece.receiveShadow = !i;
    [result, pivot, neck][Math.floor(j / 2)].add(piece);
  });
  result.scale.setScalar(heavy ? 1.07 : 1);
  result.userData.drive = (t, kick, moving) => {
    pivot.rotation.x =
      0.019 * Math.sin(t * 2.25) + moving * 0.115 - kick * 0.15;
    pivot.rotation.y =
      0.05 * Math.sin(t * 1.23) + moving * 0.103 * Math.sin(t * 23);
    neck.rotation.y =
      0.32 * Math.sin(t * 0.89) * Math.sin(t * 0.44) * (1 - kick);
    neck.rotation.x = 0.06 * Math.cos(t * 1.33);
  };
  return result;
}
