import * as T from "three";

// Cloth is pinned down the hoist. Integrating wind speed keeps the folds
// travelling continuously, including through a change in weather.
export function standard(scene, texture, x, y, z) {
  const blue = x < 0;
  const map = texture(512, (c, n) => {
    c.fillStyle = blue ? "#064675" : "#a4260f";
    c.fillRect(0, 0, n, n);
    c.fillStyle = blue ? "#48d9ff" : "#ff9a36";
    for (const v of [18, 474]) c.fillRect(0, v, n, 18);
    c.fillRect(12, 0, 14, n);
    c.fillStyle = "#fff2ca";
    const polygon = (pts) => {
      c.beginPath();
      for (const [a, b] of pts) c.lineTo(a, b);
      c.closePath();
      c.fill();
    };
    if (blue) {
      for (let i = 0; i < 2; i++) {
        const v = i * 103;
        polygon([
          [102, 220 + v],
          [240, 92 + v],
          [378, 220 + v],
          [378, 296 + v],
          [240, 170 + v],
          [102, 296 + v],
        ]);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const u = 110 + i * 86;
        polygon([
          [u, 412],
          [u + 48, 108],
          [u + 110, 86],
          [u + 48, 370],
        ]);
      }
    }
    for (let j = 0; j < n; j += 4) {
      c.fillStyle = "#00000014";
      c.fillRect(0, j, n, 1);
    }
  });
  const metal = new T.MeshStandardMaterial({
    color: 0x9d8050,
    metalness: 0.56,
    roughness: 0.42,
  });
  const pole = new T.Mesh(
    new T.CylinderGeometry(0.035, 0.054, 2.61, 12),
    metal,
  );
  pole.position.set(x, y + 1.28, z);
  const tip = new T.Mesh(new T.OctahedronGeometry(0.098), metal);
  tip.scale.y = 1.7;
  tip.position.copy(pole.position);
  tip.position.y += 1.31;
  const geo = new T.PlaneGeometry(1, 1, 24, 9);
  const cloth = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.88 }),
  );
  cloth.position.copy(tip.position);
  cloth.position.y -= 0.16;
  cloth.rotation.y = -Math.PI / 2;
  cloth.scale.setScalar(0.57);
  cloth.castShadow = cloth.receiveShadow = true;
  cloth.frustumCulled = false;
  scene.add(pole, tip, cloth);
  const { position, uv } = geo.attributes;
  let phase = blue ? 0 : 2,
    last;
  return (t, wind) => {
    phase += (t - (last ?? t)) * (3.5 + wind * 2);
    last = t;
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        v = 1 - uv.getY(i);
      const ripple =
        Math.sin(u * 8 - phase + v * 0.86) +
        0.36 * Math.sin(u * 16 - phase * 1.47 - v);
      const reach =
        2.38 * u * (1 - 0.18 * Math.max(0, 1 - wind)) -
        0.31 * u ** 5 * (1 - Math.abs(2 * v - 1));
      position.setXYZ(
        i,
        reach,
        -1.41 * v - u * u * (0.36 / wind + 0.095 * ripple),
        u * (0.25 * wind * ripple + 0.28),
      );
    }
    position.needsUpdate = true;
    geo.computeVertexNormals();
  };
}
