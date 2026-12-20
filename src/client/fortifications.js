import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const TAU = Math.PI * 2,
  quarter = Math.PI / 2;
const iron = 0x494c4d,
  edge = 0xaaa59a,
  oxide = 0x974d28,
  tar = 0x201e20,
  brass = 0xd89c45;
const profile = (r) => -0.165 + 0.18 * T.MathUtils.smoothstep(r, 0.19, 0.65);

// The bowl is shallow enough to walk into. Ignore its broken, raised rim when
// placing a rigid miniature base so crossing the loose rubble never causes a jump.
export function fieldHeight(g, u, x, z) {
  if (u.mesh === "tank") return 0;
  for (const [kind, [cx, cz, w, d]] of g.ground) {
    const a = (x - cx) / w,
      b = (z - cz) / d;
    if (kind === "crater") {
      const r = Math.hypot(a, b);
      if (r < 1) return profile(r) * (1 - T.MathUtils.smoothstep(r, 0.81, 1));
    } else if (kind === "trench") {
      const r = Math.max(Math.abs(a), Math.abs(b));
      if (r < 1) return -0.114 * (1 - T.MathUtils.smoothstep(r, 0.71, 1));
    }
  }
  return 0;
}

// Clip only the painted floor and its hex overlay. The invisible picking plane
// remains continuous, so moving into a crater uses the normal hex coordinates.
function excavate(g, floor, grid) {
  // A negative half-height denotes a rectangular trench lining.
  const holes = g.ground
    .filter(([kind]) => kind === "crater" || kind === "trench")
    .map(
      ([kind, [x, z, w, d]]) =>
        new T.Vector4(x, z, w, kind === "crater" ? d : -d),
    );
  if (!holes.length) return;
  const test = `uniform vec4 impact[${holes.length}];
    bool inBasin(vec2 at){
      for(int i=0;i<${holes.length};i++) {
        vec2 v=(at-impact[i].xy)/impact[i].zw;
        if(impact[i].w<0.){
          if(abs(v.x)<.949 && abs(v.y)<.794) return true;
        } else if(dot(v,v)<.49) return true;
      }
      return false;
    }\n`;
  const old = floor.material.onBeforeCompile.bind(floor.material);
  floor.material.onBeforeCompile = (shader, renderer) => {
    old(shader, renderer);
    shader.uniforms.impact = { value: holes };
    shader.vertexShader =
      "varying vec2 impactUV;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nimpactUV=vec2(position.x,-position.y);",
      );
    shader.fragmentShader =
      test +
      "varying vec2 impactUV;\n" +
      shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif(inBasin(impactUV))discard;",
      );
  };
  grid.material.uniforms.impact = { value: holes };
  grid.material.fragmentShader =
    test +
    grid.material.fragmentShader.replace(
      /void main\s*\(\s*\)\s*\{/,
      "$&\nif(inBasin(vec2(p.x,-p.y)))discard;",
    );
}

// Static details are batched by finish across both sides of the battlefield.
// Vertex paints preserve variations such as scorched hulls and darkened hems.
function workshop({ scene, wear, texture, rnd }) {
  const finishes = new Map();
  const grit = texture(256, (c, n) => {
    c.fillStyle = "#e6dfd3";
    c.fillRect(0, 0, n, n);
    for (let j = 0; j < 22000; j++) {
      c.fillStyle = rnd() < 0.5 ? "#3624195e" : "#ffffff79";
      c.fillRect(n * rnd(), n * rnd(), 1 + rnd() * 2, 1 + rnd() * 2);
    }
  });
  const timber = texture(256, (c, n) => {
    c.fillStyle = "#f2dfc9";
    c.fillRect(0, 0, n, n);
    for (let j = 0; j < 370; j++) {
      const x = rnd() * n,
        y = rnd() * n;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(
        x + 4,
        y - 35,
        x - 4,
        y - 63,
        x + rnd() * 3,
        y - rnd() * 173,
      );
      c.strokeStyle = rnd() > 0.3 ? "#4a271753" : "#fffad666";
      c.lineWidth = 0.6 + rnd() * 3;
      c.stroke();
    }
  });
  function batch(name, map, metalness, roughness, bumpScale) {
    const m = new T.MeshStandardMaterial({
      name,
      map,
      vertexColors: true,
      metalness,
      roughness,
      bumpMap: map,
      bumpScale,
    });
    finishes.set(m, []);
    return m;
  }
  const metal = batch("Weathered iron", wear, 0.42, 0.69, 0.024),
    earth = batch("Shrapnel and soil", grit, 0.02, 0.97, 0.048),
    sack = batch("Sacking", grit, 0.01, 0.96, 0.009),
    board = batch("Creosote boards", timber, 0.03, 0.87, 0.012),
    heat = new T.MeshBasicMaterial({
      name: "Cooling metal",
      vertexColors: true,
    });
  finishes.set(heat, []);
  let frame = new T.Matrix4();
  function withFrame(p, rot, fn) {
    const previous = frame;
    frame = previous
      .clone()
      .multiply(
        new T.Matrix4()
          .makeRotationFromEuler(new T.Euler(...rot))
          .setPosition(...p),
      );
    fn();
    frame = previous;
  }
  function part(geo, c, [x, y, z], rot = [0, 0, 0], mat = metal) {
    const p = geo.attributes.position;
    if (!geo.attributes.uv)
      geo.setAttribute(
        "uv",
        new T.BufferAttribute(new Float32Array(p.count * 2), 2),
      );
    if (!geo.attributes.color) {
      const color = new T.Color(c);
      const colors = new Float32Array(3 * p.count);
      for (let j = 0; j < p.count; j++) color.toArray(colors, 3 * j);
      geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    }
    geo.applyMatrix4(
      new T.Matrix4()
        .makeRotationFromEuler(new T.Euler(...rot))
        .setPosition(x, y, z),
    );
    geo.applyMatrix4(frame);
    finishes.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  }
  function box(c, p, size, rot, mat, round = 0) {
    part(
      round
        ? new RoundedBoxGeometry(...size, 1, round)
        : new T.BoxGeometry(...size),
      c,
      p,
      rot,
      mat,
    );
  }
  function pin(c, p, r, h, rot, segments = 10, mat) {
    part(new T.CylinderGeometry(r, r, h, segments), c, p, rot, mat);
  }
  function wire(c, pts, r, mat) {
    const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
    part(
      new T.TubeGeometry(curve, Math.max(5, pts.length * 2), r, 5, false),
      c,
      [0, 0, 0],
      undefined,
      mat,
    );
  }
  function finish() {
    for (const [m, geos] of finishes) {
      if (!geos.length) continue;
      const o = new T.Mesh(mergeGeometries(geos), m);
      o.name = "Field works / " + m.name;
      o.castShadow = o.receiveShadow = m !== heat;
      scene.add(o);
    }
    finishes.clear();
    return (t) =>
      heat.color.setScalar(
        0.74 + 0.15 * Math.sin(3.2 * t) + 0.09 * Math.sin(t * 7.91),
      );
  }
  return {
    rnd,
    part,
    box,
    pin,
    wire,
    withFrame,
    earth,
    board,
    sack,
    heat,
    finish,
  };
}

// The three I-beams form an orthogonal tripod. Equal inclinations put the
// lower flange corners of all three members on the ground simultaneously.
function hedgehogs({ rnd, box, pin, withFrame }, w, d) {
  const half = Math.min(w * 0.44, d * 0.89),
    angle = Math.acos(1 / Math.sqrt(3));
  const pivot = half * Math.cos(angle) + 0.058 * Math.sin(angle);
  for (let i = -1; i <= 1; i++) {
    const turn = 0.17 + i * 0.43;
    withFrame([i * w * 0.59, pivot, 0], [0, turn, 0], () => {
      for (let k = 0; k < 3; k++) {
        withFrame([0, 0, 0], [angle, (TAU * k) / 3, 0, "YXZ"], () => {
          box(0x6c5141, [0, 0, 0], [0.021, 2 * half, 0.104]);
          for (const s of [-1, 1]) {
            box(iron, [0, 0, s * 0.051], [0.105, 2 * half, 0.014]);
            box(0x8f8270, [s * 0.048, 0, s * 0.051], [0.009, 2 * half, 0.015]);
            for (const e of [-1, 1]) {
              box(
                oxide,
                [0, e * (half - 0.018), s * 0.051],
                [0.106, 0.036, 0.016],
              );
              if (e > 0)
                box(
                  0xdea84d,
                  [0, half - 0.089, s * 0.051],
                  [0.106, 0.044, 0.016],
                );
              pin(
                edge,
                [0, e * 0.115, s * 0.064],
                0.016,
                0.019,
                [quarter, 0, 0],
                6,
              );
            }
            box(0x776c60, [0, 0, s * 0.061], [0.153, 0.19, 0.012]);
          }
          for (let j = 0; j < 5; j++)
            box(
              oxide,
              [(rnd() - 0.5) * 0.08, (rnd() - 0.5) * half * 1.7, 0.059],
              [0.017, 0.012 + rnd() * 0.051, 0.003],
            );
        });
      }
      pin(0x92705a, [0, 0, 0], 0.107, 0.21, undefined, 6);
      pin(edge, [0, 0.11, 0], 0.055, 0.047, undefined, 6);
    });
  }
}

function bag({ rnd, part, sack, wire }, width, color) {
  const geo = new T.SphereGeometry(1, 16, 10);
  const pos = geo.attributes.position,
    shades = [];
  const pow = (n, e) => Math.sign(n) * Math.abs(n) ** e;
  const phase = rnd() * TAU;
  for (let j = 0; j < pos.count; j++) {
    const a = pow(pos.getX(j), 0.46),
      b = pow(pos.getY(j), 0.58),
      c = pow(pos.getZ(j), 0.54);
    const crease = 1 - 0.12 * Math.sin(13 * a + phase) ** 8 * Math.abs(a);
    pos.setXYZ(
      j,
      width * 0.5 * a,
      0.076 * b * crease * (1 - 0.28 * a * a),
      0.148 * c * crease,
    );
    shades.push(
      ...new T.Color(color)
        .multiplyScalar(0.73 + 0.23 * b + 0.09 * Math.sin(12 * a + phase))
        .toArray(),
    );
  }
  geo.computeVertexNormals();
  geo.setAttribute("color", new T.Float32BufferAttribute(shades, 3));
  part(geo, 0, [0, 0, 0], undefined, sack);
  for (const s of [-1, 1]) {
    wire(
      0xa58c64,
      [
        [-width * 0.48, 0, s * 0.074],
        [-width * 0.32, 0.006, s * 0.145],
        [0.02, 0, s * 0.15],
        [width * 0.31, 0.002, s * 0.144],
        [width * 0.47, 0.002, s * 0.083],
      ],
      0.006,
      sack,
    );
  }
}

function trench(kit, w, d, ice) {
  const { rnd, box, pin, withFrame, board, earth } = kit;
  const wood = [0x9c7148, 0xa27952, 0x815e40, 0xbc9061, 0x845735];
  const cloth = ice
    ? [0xcdd4cf, 0xabbaac, 0xc3c4b5]
    : [0xbfa371, 0xb9a072, 0xcead78, 0xaa956f];
  const front = d - 0.158;
  box(
    0x362b22,
    [0, -0.143, 0],
    [2 * w - 0.03, 0.029, 2 * d - 0.04],
    undefined,
    earth,
    0.01,
  );
  for (const s of [-1, 1]) {
    box(
      0x644b33,
      [s * (w - 0.091), -0.077, 0],
      [0.17, 0.169, 2 * d - 0.19],
      undefined,
      board,
    );
    box(
      wood[1],
      [s * (w - 0.225), -0.095, 0],
      [0.147, 0.075, 2 * d - 0.48],
      undefined,
      board,
      0.007,
    );
    for (let i = 0; i < 29; i++) {
      const along = (rnd() - 0.5) * (2 * w - 0.2);
      const r = 0.028 + 0.081 * rnd();
      kit.part(
        new T.DodecahedronGeometry(r, 0).scale(1.45, 0.88, 1),
        i % 3 ? 0x7e715b : 0x574b3d,
        [along, 0.021, s * (d - 0.04 + rnd() * 0.073)],
        [rnd(), rnd(), rnd()],
        earth,
      );
    }
  }
  const step = (2 * w) / 21;
  for (let i = -10; i <= 10; i++) {
    const x = i * step,
      y = -0.119 + rnd() * 0.006;
    box(
      wood[Math.floor(rnd() * wood.length)],
      [x, y, 0],
      [step - 0.012, 0.032, 2 * (d - 0.265)],
      [0, (rnd() - 0.5) * 0.02, 0],
      board,
      0.007,
    );
    for (const s of [-1, 1])
      pin(iron, [x, y + 0.017, s * (d - 0.36)], 0.014, 0.006, undefined, 6);
  }
  for (const s of [-1, 1]) {
    const rail = s * front;
    for (let j = -2; j < 2; j++) {
      box(
        wood[Math.abs(j) * 2],
        [0, 0.086 + j * 0.105, rail],
        [2 * w - 0.05, 0.099, 0.184],
        undefined,
        board,
        0.009,
      );
    }
    for (let i = -3; i <= 3; i++) {
      const x = i * w * 0.307;
      box(
        iron,
        [x, 0.081, rail - s * 0.098],
        [0.072, 0.457, 0.055],
        [s * 0.04, 0, 0.02],
      );
      box(oxide, [x, 0.293, rail - s * 0.098], [0.077, 0.028, 0.059]);
      pin(edge, [x, 0.15, rail - s * 0.13], 0.019, 0.019, [quarter, 0, 0], 6);
    }
    // Offset joints between courses. A gap in the upper row is a firing slit.
    const length = w / 4;
    for (let layer = 0; layer < 2; layer++)
      for (let i = 0; i < 8 + layer; i++) {
        if (layer && i === (s > 0 ? 3 : 5)) continue;
        const end = layer && (i === 0 || i === 8);
        const along = layer ? (i - 4) * length : (i - 3.5) * length;
        const local = along - (end ? Math.sign(along) * 0.25 * length : 0);
        withFrame(
          [local, 0.254 + layer * 0.125, rail + (rnd() - 0.5) * 0.036],
          [(rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.072],
          () => {
            bag(
              kit,
              (end ? 0.51 : 1.01) * length,
              cloth[Math.floor(rnd() * cloth.length)],
            );
          },
        );
      }
  }
  for (let i = 0; i < 10; i++)
    pin(
      brass,
      [
        (rnd() - 0.5) * w * 1.4,
        -0.086,
        (i % 2 ? 1 : -1) * (0.37 + rnd() * 0.12),
      ],
      0.012,
      0.06,
      [quarter, rnd() * TAU, 0, "YXZ"],
      7,
    );
}

function crater({ part, earth, rnd, box, heat }, w, d, theme) {
  const color =
    [
      0x908176, 0xd4a575, 0xcbdae4, 0x71686f, 0x99815e, 0x77605c, 0x908176,
      0x807870, 0x75665a, 0xb7986f,
    ][theme] ?? 0x85756a;
  const geo = new T.RingGeometry(0.0001, 1.06, 88, 19);
  const pos = geo.attributes.position,
    shades = [];
  const seed = rnd() * TAU;
  function rim(a) {
    return (
      0.73 +
      0.04 * Math.sin(5 * a + seed) +
      0.024 * Math.cos(9 * a) +
      0.018 * Math.sin(17 * a)
    );
  }
  function mound(r, a) {
    const lip = Math.exp(-((r - rim(a)) ** 2) * 79);
    const scatter =
      0.78 + 0.16 * Math.cos(a * 12 + seed) + 0.18 * Math.cos(a * 7);
    return (
      profile(r) +
      lip * 0.255 * scatter -
      0.087 * T.MathUtils.smoothstep(r, 0.94, 1.07)
    );
  }
  for (let j = 0; j < pos.count; j++) {
    const u = pos.getX(j),
      v = pos.getY(j),
      r = Math.hypot(u, v),
      a = Math.atan2(v, u);
    const noise = Math.sin(a * 41 + seed) * Math.sin(a * 65 + r * 9);
    const rough = T.MathUtils.smoothstep(r, 0.32, 0.74);
    const height = mound(r, a) + noise * 0.053 * rough;
    pos.setXYZ(j, w * u, d * v, height);
    const singe =
      0.055 +
      0.31 * T.MathUtils.smoothstep(r, 0.15, 0.62) +
      0.48 * T.MathUtils.smoothstep(r, 0.67, 0.9);
    shades.push(
      ...new T.Color(color)
        .multiplyScalar(singe * (1 + 0.32 * noise + 0.24 * rnd()))
        .toArray(),
    );
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(shades, 3));
  geo.computeVertexNormals();
  part(geo, color, [0, 0, 0], [-quarter, 0, 0], earth);
  for (let j = 0; j < 127; j++) {
    const a = j * 2.4,
      r = rim(a) + rnd() * 0.29 - 0.061;
    const size = 0.026 + 0.142 * rnd() ** 3;
    const rock = new T.DodecahedronGeometry(1, 0).scale(
      size,
      0.71 * size,
      1.6 * size,
    );
    const c = new T.Color(j % 4 ? color : 0x45403c).multiplyScalar(
      0.42 + 0.46 * rnd(),
    );
    const h = Math.max(0.002, mound(r, a) - 0.018);
    part(
      rock,
      c,
      [w * r * Math.cos(a), h, -d * r * Math.sin(a)],
      [rnd(), a + rnd(), rnd()],
      earth,
    );
  }
  for (let j = 0; j < 20; j++) {
    const a = TAU * rnd(),
      r = rnd() * 0.43 + 0.12;
    box(
      j % 4 ? tar : 0xfd7524,
      [w * r * Math.cos(a), mound(r, a) + 0.012, -d * r * Math.sin(a)],
      [0.032, 0.028, 0.034 + 0.086 * rnd()],
      [rnd(), a, rnd()],
      j % 4 ? earth : heat,
    );
  }
}

// A knocked-out assault gun, with a thrown track, drooping barrel, ruptured
// engine louvers and a raised hatch. The profile is built along local X.
function wreck(kit, side) {
  const { rnd, box, part, pin, wire, withFrame, heat } = kit;
  const paint = side ? 0x84503a : 0x596261,
    faded = side ? 0xad6e46 : 0x7e8073;
  function shell(points, start, depth, c) {
    const shape = new T.Shape(points.map((p) => new T.Vector2(...p)));
    const plate = new T.ExtrudeGeometry(shape, {
      depth,
      bevelSize: 0.023,
      bevelThickness: 0.017,
      bevelSegments: 2,
      steps: 1,
    });
    // When using an extruded profile, tile the same rust across its side and cap.
    const uv = plate.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * 0.4 + 0.6, uv.getY(i) * 0.62);
    part(plate, c, [0, 0, start]);
  }
  const shellPoints = [
    [-1.79, 0.18],
    [-1.79, 0.45],
    [-1.53, 0.69],
    [-0.83, 0.78],
    [0.43, 0.78],
    [1.02, 0.54],
    [1.2, 0.35],
    [0.92, 0.19],
  ];
  shell(shellPoints, -0.402, 0.804, paint);
  for (const s of [-1, 1]) {
    const track = s * 0.505;
    // Shock-blackened suspension, side armour and exposed wheel hubs.
    shell(
      [
        [-1.73, 0.21],
        [-1.48, 0.058],
        [0.83, 0.058],
        [1.123, 0.32],
        [0.99, 0.48],
        [-1.58, 0.48],
      ],
      track - 0.091,
      0.182,
      tar,
    );
    for (let j = 0; j < 8; j++) {
      const x = -1.55 + j * 0.35,
        y = 0.224 + (j === 0 || j === 7 ? 0.09 : 0);
      for (const [r, h, c, z] of [
        [0.17, 0.195, iron, 0.002],
        [0.137, 0.041, oxide, 0.087],
        [0.108, 0.023, tar, 0.113],
        [0.068, 0.032, faded, 0.127],
        [0.032, 0.021, edge, 0.15],
      ])
        pin(c, [x, y, track + s * z], r, h, [quarter, 0, 0], 16);
      for (let k = 0; k < 5; k++) {
        const a = (k * TAU) / 5;
        pin(
          0xa99888,
          [x + 0.084 * Math.cos(a), y + 0.084 * Math.sin(a), track + 0.128 * s],
          0.009,
          0.016,
          [quarter, 0, 0],
          5,
        );
      }
    }
    const broken = (side ? 1 : -1) === s;
    for (let j = 0; j < 20; j++) {
      const x = -1.56 + j * 0.133;
      for (const top of [false, true]) {
        const loose = broken && top && j > 12;
        const drop = loose ? Math.min(0.47, (j - 12) ** 2 * 0.023) : 0;
        const z = loose ? s * (0.5 + 0.082 * Math.sin((j - 12) * 0.7)) : track;
        const y = top
          ? 0.521 - drop
          : 0.041 + 0.032 * Math.max(0, Math.abs(j - 9.5) - 8);
        const bend = loose ? (drop > 0.46 ? -0.14 : -0.64) : 0;
        withFrame([x, y, z], [0, 0, bend], () => {
          box(iron, [0, 0, 0], [0.124, 0.064, 0.251]);
          box(0x817b70, [0, 0.028, 0], [0.041, 0.031, 0.257]);
          pin(
            oxide,
            [0.055, -0.007, 0.122 * s],
            0.021,
            0.028,
            [quarter, 0, 0],
            7,
          );
        });
      }
    }
    for (const end of [-1, 1]) {
      if (end === 1 && broken) continue;
      for (let j = -2; j <= 2; j++) {
        const a = j * 0.56;
        box(
          iron,
          [
            -0.33 + end * (1.232 + 0.22 * Math.cos(a)),
            0.297 + 0.215 * Math.sin(a),
            track,
          ],
          [0.067, 0.101, 0.25],
          [0, 0, end * a],
        );
      }
    }
    for (let j = 0; j < 5; j++) {
      if (broken && j >= 3) continue;
      const x = -1.452 + j * 0.55;
      withFrame([x, 0.604, track], [0, 0, j === 0 ? -0.076 : 0], () => {
        box(
          j === 0 ? oxide : paint,
          [0, 0, 0],
          [0.536, 0.091, 0.29],
          undefined,
          undefined,
          0.022,
        );
        box(
          faded,
          [0, -0.046, s * 0.123],
          [0.522, 0.119, 0.031],
          undefined,
          undefined,
          0.014,
        );
        for (const end of [-1, 1])
          pin(
            edge,
            [end * 0.184, -0.048, s * 0.141],
            0.023,
            0.024,
            [quarter, 0, 0],
            6,
          );
        if (j === 2)
          for (let i = 0; i < 2; i++)
            box(
              0xd6ae5e,
              [-0.098 + i * 0.1, 0.047, 0],
              [0.048, 0.008, 0.231],
              [0, 0.19, 0],
            );
      });
    }
    wire(
      0xaaa18b,
      [
        [-1.15, 0.65, track],
        [-0.81, 0.547, s * 0.63],
        [-0.48, 0.49, s * 0.665],
        [-0.16, 0.635, s * 0.62],
      ],
      0.014,
    );
    for (const j of [-1, 1]) {
      const x = -1.42 + j * 0.144;
      pin(oxide, [x, 0.713, s * 0.303], 0.067, 0.24, [s * 0.2, 0, 0.16]);
      pin(tar, [x - 0.02, 0.84, s * 0.33], 0.049, 0.018, [s * 0.2, 0, 0.16]);
    }
    for (let j = 0; j < 5; j++) {
      const x = -1.54 + j * 0.101;
      box(
        iron,
        [x, 0.739, s * 0.13],
        [0.08, 0.068, 0.212],
        [rnd() * 0.26, 0, 0.3 + rnd() * 0.31],
      );
      box(
        0xed551e,
        [x + 0.047, 0.728, s * 0.13],
        [0.022, 0.019, 0.178],
        undefined,
        heat,
      );
    }
    // Salvage straps and snap-off antenna.
    pin(faded, [-0.65, 0.849, s * 0.322], 0.062, 0.164);
    wire(
      iron,
      [
        [-0.65, 0.9, s * 0.322],
        [-0.66, 1.15, s * 0.32],
        [-0.91, 1.34, s * 0.33],
        [-1.11, 1.41, s * 0.39],
      ],
      0.013,
    );
  }
  // A puncture over the power pack has torn and peeled back the deck.
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    withFrame([-1.07, 0.779, 0], [0, a, 0], () => {
      box(
        i % 2 ? oxide : tar,
        [0.184, 0.037, 0],
        [0.14, 0.031, 0.081],
        [0, 0.08, -0.22 - rnd() * 0.67],
      );
      box(0xff571c, [0.08, 0.014, 0], [0.083, 0.021, 0.014], undefined, heat);
    });
  }
  pin(tar, [-1.07, 0.777, 0], 0.24, 0.031, undefined, 18);
  pin(tar, [-0.069, 0.799, 0], 0.462, 0.111, undefined, 28);
  withFrame(
    [-0.069, 0.834, 0],
    [side ? 0.08 : -0.14, side ? 0.17 : -0.15, -0.069],
    () => {
      pin(iron, [0, 0.045, 0], 0.442, 0.107, undefined, 24);
      part(new T.CylinderGeometry(0.36, 0.534, 0.31, 12), paint, [0, 0.238, 0]);
      pin(faded, [0, 0.4, 0], 0.364, 0.041, undefined, 12);
      pin(iron, [-0.072, 0.44, 0.021], 0.219, 0.065, undefined, 24);
      pin(tar, [-0.072, 0.474, 0.021], 0.166, 0.009, undefined, 24);
      pin(paint, [-0.265, 0.619, 0.021], 0.19, 0.052, [0, 0, 1.23], 24);
      pin(iron, [-0.237, 0.609, 0.021], 0.132, 0.025, [0, 0, 1.23], 24);
      for (let j = 0; j < 12; j++) {
        const a = (j * TAU) / 12;
        pin(
          edge,
          [-0.072 + 0.193 * Math.cos(a), 0.477, 0.021 + 0.193 * Math.sin(a)],
          0.011,
          0.014,
          undefined,
          6,
        );
      }
      for (const s of [-1, 1]) {
        box(
          iron,
          [0.041, 0.212, s * 0.422],
          [0.49, 0.151, 0.113],
          [s * -0.31, 0, 0],
          undefined,
          0.029,
        );
        for (let j = 0; j < 4; j++)
          pin(
            oxide,
            [-0.151 + j * 0.114, 0.229, s * 0.48],
            0.041,
            0.074,
            [quarter, 0, 0],
            10,
          );
        for (let j = 0; j < 3; j++)
          box(
            faded,
            [-0.387, 0.259, s * (0.2 + 0.074 * j)],
            [0.164, 0.128, 0.06],
            [0, s * 0.35, 0.043 * j],
          );
      }
      withFrame([0.385, 0.234, 0], [0, 0, -0.142], () => {
        const bore = [0, 0, quarter];
        for (const [x, r, h, c] of [
          [0.12, 0.177, 0.332, paint],
          [0.36, 0.102, 0.31, iron],
          [0.81, 0.073, 0.813, iron],
          [0.49, 0.115, 0.04, faded],
          [0.66, 0.088, 0.036, oxide],
          [1.05, 0.088, 0.036, oxide],
          [1.292, 0.107, 0.229, iron],
          [1.398, 0.121, 0.04, edge],
          [1.421, 0.087, 0.015, tar],
        ])
          pin(c, [x, 0, 0], r, h, bore, 18);
        for (let j = 0; j < 3; j++)
          box(tar, [1.223 + j * 0.052, 0, 0], [0.029, 0.099, 0.206]);
      });
    },
  );
  // Scattered links and shell fragments follow the direction of the impact.
  for (let j = 0; j < 20; j++) {
    const x = 1.1 + rnd() * 0.766;
    box(
      j % 3 ? iron : oxide,
      [x, 0.056, (rnd() - 0.5) * 1.03],
      [0.058 + rnd() * 0.21, 0.056, 0.075 + rnd() * 0.11],
      [rnd() * 0.48, rnd() * TAU, rnd() * 0.55],
    );
  }
}

export function fortifications(options) {
  const { g, floor, grid } = options;
  const kit = workshop(options);
  excavate(g, floor, grid);
  g.walls.forEach(([x, z, w, d], i) => {
    if (g.features[i] !== "wreck") return;
    kit.withFrame(
      [x, 0, z],
      [0, (w < d ? quarter : 0) + (i % 2 ? Math.PI : 0), 0],
      () => wreck(kit, i % 2),
    );
  });
  for (const [kind, [x, z, w, d]] of g.ground) {
    kit.withFrame([x, 0, z], [0, 0, 0], () => {
      if (kind === "trap") hedgehogs(kit, w, d);
      if (kind === "trench") trench(kit, w, d, g.scene === 2);
      if (kind === "crater") crater(kit, w, d, g.scene);
    });
  }
  return kit.finish();
}
