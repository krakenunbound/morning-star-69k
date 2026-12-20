import * as T from "three";

// Signed local curvature darkens crevices and picks out worn raised edges.
function relief(geo) {
  const { position: p, normal: n } = geo.attributes;
  const sum = new Float32Array(p.count),
    degree = new Uint16Array(p.count);
  const faces = geo.index.array;
  for (let j = 0; j < faces.length; j += 3) {
    for (let k = 0; k < 3; k++) {
      let a = faces[j + k],
        b = faces[j + ((k + 1) % 3)];
      let x = p.getX(a) - p.getX(b),
        y = p.getY(a) - p.getY(b),
        z = p.getZ(a) - p.getZ(b);
      let d = Math.max(0.00001, Math.hypot(x, y, z));
      let slope =
        ((n.getX(a) - n.getX(b)) * x +
          (n.getY(a) - n.getY(b)) * y +
          (n.getZ(a) - n.getZ(b)) * z) /
        d;
      sum[a] += slope;
      sum[b] += slope;
      degree[a]++;
      degree[b]++;
    }
  }
  return sum.map((v, i) =>
    T.MathUtils.clamp(v / (degree[i] || 1), -0.55, 0.52),
  );
}

export function paintOrk(source, index) {
  const geo = source.clone();
  const { position: p, normal: n } = geo.attributes,
    edge = relief(geo);
  const skin = [0x72933a, 0x92ad41, 0x719536, 0x8eac51][index - 4],
    accent = [0xae3620, 0xa72d1d, 0xd99b24, 0x386071][index - 4];
  const gun = 0x47505a,
    leather = 0x543d31,
    cloth = 0x643328,
    steel = 0x919187,
    brass = 0xd8993a,
    ivory = 0xffdf9e;
  const highlight = new T.Color(0xefe0c6),
    color = new T.Color(),
    rgb = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      ax = Math.abs(x);
    let c = skin;
    if (index === 4) {
      if (y < 0.38) c = leather;
      else if (y < 1.21) c = cloth;
      else if (y < 1.45) c = leather;
      if (x > 0.39 && y < 1.13) c = y < 0.28 ? gun : accent;
      if ((x < -0.83 && y < 2.05) || (x > 1.02 && y < 2.02)) {
        c = y < 1.22 || ax > 1.46 ? steel : gun;
        if (y > 1.37 && y < 1.56) c = brass;
      }
      if (y > 2.35 || z < -0.38) c = gun;
      if (ax > 0.48 && y > 1.96) c = y < 2.04 ? brass : accent;
      if (Math.abs(x - 0.21) < 0.32 && y > 1.57 && y < 2.36 && z > 0.36) {
        c = skin;
        if (y > 1.78 && y < 1.96 && z > 0.605) c = ivory;
      }
      if (y > 1.25 && y < 1.41 && ax < 0.185 && z > 0.195) c = brass;
    } else {
      if (y < 0.39) c = leather;
      else if (y < 0.84) c = cloth;
      else if (y < 0.937) c = leather;
      if (z < -0.17 && y > 0.79) c = gun;
      if (y > 1.617 || (y > 1.31 && x < -0.19 && x > -0.46 && z > -0.08))
        c = accent;
      if (y > 1.929 || (y > 1.64 && ax > 0.192)) c = gun;
      if (y > 1.68 && y < 1.778 && ax > 0.203) c = brass;
      if (z > 0.215 && y > 1.294 && y < 1.628 && ax < 0.264) c = skin;
      if (y > 1.36 && y < 1.454 && z > 0.356 && ax < 0.187) c = ivory;
      if (z > 0.144 && y < 1.31 && y > 0.895 && x > -0.399) {
        c = gun;
        if (y > 1.047 && y < 1.227 && x < 0.09) c = accent;
        if (x > 0.514 && y > 1.034) c = x < 0.585 ? brass : steel;
        if (y < 1.038 && x > 0.25 && x < 0.558) c = skin;
        if (x < -0.206 && y < 1.026) c = skin;
      }
      if (x < -0.42 && y > 1.265 && y < 1.404) c = leather;
      if (ax < 0.176 && y > 0.66 && y < 0.875 && z > 0.18) c = brass;
    }
    color
      .setHex(c)
      .multiplyScalar((0.82 + 0.19 * n.getY(i)) * (1 + edge[i] * 1.31));
    if (c !== skin) color.lerp(highlight, Math.max(0, edge[i] - 0.18) * 0.44);
    color.toArray(rgb, i * 3);
  }
  geo.setAttribute("color", new T.BufferAttribute(rgb, 3));
  return geo;
}
