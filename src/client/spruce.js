import * as T from "three";

// A whorl is made of drooping boughs with staggered side shoots.
// Snow is carried by the upper folds of each shoot.
function spruce(rnd) {
  const vertices = [],
    colors = [];
  function tri(a, b, c, color) {
    vertices.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(...color);
  }
  const bark = [0.091, 0.051, 0.032];
  for (let i = 0; i < 7; i++) {
    const trunk = (j, y, r) => [
      r * Math.sin((j * 6.2831853) / 7),
      y,
      r * Math.cos((j * 6.2831853) / 7),
    ];
    const a = trunk(i, -0.12, 0.021),
      b = trunk(i + 1, -0.12, 0.021),
      c = trunk(i, 0.99, 0.002),
      d = trunk(i + 1, 0.99, 0.002);
    tri(a, b, c, bark);
    tri(b, c, d, bark);
  }
  for (let j = 0; j < 14; j++) {
    const t = j / 14,
      N = Math.round(10 - 5 * t);
    for (let k = 0; k < N; k++) {
      const angle = j * 2.4 + ((k + rnd() * 0.6) * Math.PI * 2) / N,
        cs = Math.cos(angle),
        sn = Math.sin(angle);
      const length = (0.225 - 0.192 * t) * (0.7 + rnd() * 0.5);
      const base = 0.225 + t * 0.8 + 0.033 * rnd();
      function pt(u, v, h) {
        return [
          length * (u * cs - v * sn),
          base + length * (h - 0.44 * u + 0.25 * u ** 3) + 0.04 * t * u,
          length * (u * sn + v * cs),
        ];
      }
      const col = new T.Color()
        .setHex(rnd() < 0.5 ? 0x18413b : 0x23534a)
        .multiplyScalar(0.55 + rnd() * 0.6)
        .toArray();
      const snowy = new T.Color(0xe5f5ff)
        .multiplyScalar(0.64 + 0.36 * rnd())
        .toArray();
      for (let side of [-1, 1]) {
        for (let q = 0; q < 5; q++) {
          const u = q * 0.185,
            w = (0.35 - 0.24 * u) * side * (0.7 + 0.5 * rnd());
          const root = pt(u, 0, 0.03),
            back = pt(u + 0.24, 0, 0.07);
          const elbow = pt(u + 0.28, w * 0.55, 0.01),
            tip = pt(u + 0.32 + rnd() * 0.08, w, -0.16 - rnd() * 0.16);
          const edge = pt(u + 0.13, w * 0.56, -0.13),
            end = pt(u + 0.43, w * 0.45, -0.11);
          const crust = rnd() < 0.63 ? snowy : col;
          tri(root, back, elbow, crust);
          tri(elbow, edge, root, crust);
          tri(elbow, tip, edge, col);
          tri(elbow, end, tip, col);
          tri(elbow, back, end, rnd() < 0.4 ? crust : col);
        }
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
export function forest(scene, trees, rnd) {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 1,
  });
  const matrix = new T.Object3D(),
    batches = [];
  for (let i = 0; i < 4; i++) {
    const group = trees.filter((_, j) => j % 4 === i);
    const mesh = new T.InstancedMesh(spruce(rnd), mat, group.length);
    mesh.receiveShadow = mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    batches.push({
      mesh,
      items: group.map(([x, y, z, h]) => {
        matrix.position.set(x, y, z);
        matrix.rotation.y = rnd() * 6.28;
        matrix.scale.setScalar(h);
        matrix.updateMatrix();
        return { x, y, z, h, transform: matrix.matrix.clone() };
      }),
    });
  }
  return (camera, t, wind) => {
    for (const { mesh, items } of batches) {
      let count = 0;
      for (const { x, z, h, transform } of items) {
        const angle =
          wind *
          (0.013 +
            0.018 * Math.sin(1.66 * t + 0.36 * x + z * 0.49) +
            0.007 * Math.cos(3.1 * t + z));
        matrix.matrix.copy(transform);
        matrix.matrix.elements[4] = angle * h;
        matrix.matrix.elements[6] = 0.006 * h * Math.sin(1.9 * t + x);
        mesh.setMatrixAt(count++, matrix.matrix);
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
