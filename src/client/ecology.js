import * as T from "three";

const tau = 2 * Math.PI;
const { cos, sin } = Math;
const color = (hex, gain = 1) => new T.Color(hex).multiplyScalar(gain);

// Rough turf, fracture networks and mineral seams baked into the height map.
export function weathering(c, n, theme, rnd) {
  c.save();
  c.globalAlpha = theme === 5 ? 0.85 : theme >= 7 ? 0.21 : 0.45;
  c.lineCap = "round";
  function fault(x, y, direction, length, width, hot) {
    c.beginPath();
    c.moveTo(x, y);
    for (let i = 0; i < length; i++) {
      direction += (rnd() - 0.5) * 1.2;
      const step = 2 + rnd() * 10;
      x += cos(direction) * step;
      y += sin(direction) * step;
      c.lineTo(x, y);
    }
    c.strokeStyle = hot ? "#e8481740" : "#221b2355";
    c.lineWidth = width * 3;
    c.stroke();
    c.strokeStyle = hot ? "#ff993aca" : "#1a15269a";
    c.lineWidth = width;
    c.stroke();
    if (length > 7)
      for (const s of [-1, 1])
        fault(
          x,
          y,
          direction + s * rnd(),
          Math.floor(length * 0.57),
          width * 0.69,
          hot && rnd() > 0.28,
        );
  }
  for (let i = 0; i < (theme === 5 ? 205 : 65); i++) {
    fault(
      n * rnd(),
      n * rnd(),
      tau * rnd(),
      9 + Math.floor(23 * rnd()),
      0.7 + rnd() * 1.55,
      theme === 5 && i % 4 === 0,
    );
  }
  for (let i = 0; i < 1700; i++) {
    const x = rnd() * n,
      y = rnd() * n;
    c.strokeStyle =
      theme === 3 ? "#72ebaf39" : theme === 4 ? "#ffe68d4c" : "#c1bfc836";
    c.lineWidth = 0.5 + rnd() * 1.4;
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = x + rnd() * 25,
        b = y + rnd() * 25;
      c.moveTo(a, b);
      c.lineTo(a + rnd() * 8, b + rnd() * 5 - 2.5);
    }
    c.stroke();
  }
  if (theme >= 7) {
    c.globalAlpha = 0.68;
    // Flecks of wet leaves and split twigs, concentrated in drifts.
    for (let i = 0; i < 590; i++) {
      const x = rnd() * n,
        y = rnd() * n;
      for (let j = 0; j < 23; j++) {
        c.beginPath();
        c.ellipse(
          x + (rnd() - 0.5) * 72,
          y + (rnd() - 0.5) * 49,
          1 + rnd() * 3.1,
          0.45 + rnd() * 0.92,
          rnd() * tau,
          0,
          tau,
        );
        c.fillStyle =
          rnd() > 0.45 ? "#35281c94" : theme === 7 ? "#a0ac3759" : "#f5994788";
        c.fill();
      }
    }
  }
  c.restore();
}

// One indexed mesh per botanical variant. Each horizontal ring carries its
// own colours, allowing fluted stems, radial gills and chipped rock ledges.
function sculpture(rnd) {
  const p = [],
    rgb = [],
    indices = [];
  function point(x, y, z, shade) {
    rgb.push(shade.r, shade.g, shade.b);
    return p.push(x, y, z) / 3 - 1;
  }
  function sheet(a, b, c, d) {
    indices.push(a, b, c);
    if (d !== c) indices.push(b, d, c);
  }
  function rings(count, rows, sample) {
    const start = p.length / 3;
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < count; k++) {
        const i = sample(j, k, (k * tau) / count);
        if (!j) continue;
        const next = start + j * count + ((k + 1) % count);
        sheet(i - count, i, next - count, next);
      }
  }
  function finish() {
    const geometry = new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
  function bough(nodes, bark = 0x745339, n = 9) {
    const axis = new T.Vector3(),
      cross = new T.Vector3(0, 0, 1),
      normal = new T.Vector3();

    rings(n, nodes.length, (j, k, a) => {
      const [x, y, z, r] = nodes[j];
      if (!k) {
        const prev = nodes[Math.max(j - 1, 0)],
          next = nodes[Math.min(nodes.length - 1, j + 1)];
        axis
          .set(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2])
          .normalize();
        normal.crossVectors(axis, cross).normalize();
        cross.crossVectors(normal, axis).normalize();
      }
      const u = r * cos(a),
        v = r * sin(a);
      return point(
        x + u * normal.x + v * cross.x,
        y + u * normal.y + v * cross.y,
        z + u * normal.z + v * cross.z,
        color(bark, 0.58 + 0.46 * rnd()),
      );
    });
  }
  return { point, sheet, rings, finish, bough };
}

function mushroom(rnd, variant) {
  const { point, rings, finish } = sculpture(rnd);
  const lean = 0.14 * rnd() - 0.07,
    phase = rnd() * tau;
  const radius = [0.31, 0.39, 0.27][variant] + rnd() * 0.043;
  const hue = [0x743283, 0x2d86a3, 0xbf456f][variant];
  const glow = [0x61ffce, 0xa8fff0, 0xffc88b][variant];
  const stalk = [
    [-0.08, 0.12],
    [0.02, 0.092],
    [0.11, 0.073],
    [0.28, 0.049],
    [0.45, 0.043],
    [0.54, 0.053],
    [0.57, 0.08],
    [0.591, 0.087],
    [0.614, 0.062],
    [0.69, 0.081],
    [0.76, 0.135],
  ];
  rings(20, stalk.length, (j, k, a) => {
    const [h, r] = stalk[j],
      w = r * (1 + 0.07 * sin(13 * a + 3 * h) + 0.04 * cos(7 * a));
    return point(
      lean * h * h + 0.019 * sin(6 * h) + w * cos(a),
      h,
      0.03 * sin(5 * h) + w * sin(a),
      color(
        j === 7 ? glow : 0xc4aa93,
        (0.35 + 0.47 * h) * (0.81 + 0.19 * sin(13 * a + 3 * h)),
      ),
    );
  });
  // Shape runs from the stem through the gills, curling lip and crown.
  const cap = [
    [0.13, 0.74, 0x846388],
    [0.38, 0.71, glow],
    [0.67, 0.7, glow],
    [0.92, 0.654, glow],
    [0.986, 0.632, glow],
    [1, 0.651, hue],
    [0.995, 0.682, hue],
    [0.94, 0.75, hue],
    [0.83, 0.835, hue],
    [0.67, 0.891, hue],
    [0.5, 0.931, hue],
    [0.33, 0.955, hue],
    [0.19, 0.969, hue],
    [0.09, 0.975, hue],
    [0, 0.977, hue],
  ];
  const n = 44;
  function surface(j, a) {
    const [u, y] = cap[j],
      r = radius * u * (1 + 0.053 * sin(5 * a + phase) + 0.026 * sin(9 * a));
    return [
      lean * 0.56 - 0.018 + r * cos(a),
      y +
        (1 - u) * [0.01, -0.14, 0.088][variant] +
        u * (0.024 * sin(3 * a + phase) + 0.012 * cos(7 * a) + 0.031 * cos(a)),
      -0.017 + r * sin(a),
    ];
  }
  rings(n, cap.length, (j, k, a) => {
    const [x, y, z] = surface(j, a);
    const gill = j < 4 && k % 2;
    const gain =
      j < 5
        ? gill
          ? 0.22
          : 1.95
        : 0.44 +
          0.05 * j +
          0.15 * sin(11 * a + j * 0.2) +
          0.13 * sin(21 * a + j * 0.3);
    return point(x, y + (gill ? 0.015 : 0), z, color(cap[j][2], gain));
  });
  for (let i = 0; i < 24; i++) {
    const j = 7 + Math.floor(rnd() * 6),
      a = rnd() * tau,
      r = 0.004 + rnd() ** 2 * 0.014;
    const [x, y, z] = surface(j, a);
    rings(6, 3, (v, k, t) =>
      point(
        x + r * [0.65, 1, 0.01][v] * cos(t),
        y + r * (v - 1),
        z + r * [0.65, 1, 0.01][v] * sin(t),
        color(glow, 1.68),
      ),
    );
  }
  const geometry = finish();
  geometry.userData.spores = true;
  return geometry;
}

// Bowed, wind-pruned acacias. A moving frame keeps the cross-section of
// horizontal branches round and stitches each new segment into the last.
function windTree(rnd) {
  const { point, rings, sheet, finish, bough } = sculpture(rnd);
  bough([
    [0, -0.085, 0, 0.126],
    [0, 0.05, 0, 0.078],
    [-0.041, 0.21, 0, 0.053],
    [-0.023, 0.35, 0.005, 0.047],
    [0.06, 0.48, 0.02, 0.048],
    [0.092, 0.57, 0, 0.034],
    [0.19, 0.665, -0.01, 0.011],
  ]);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4,
      x = cos(a),
      z = sin(a);
    bough([
      [0, 0.13, 0, 0.038],
      [0.098 * x, 0.032, 0.098 * z, 0.032],
      [0.19 * x, -0.008, 0.19 * z, 0.012],
      [0.23 * x, -0.025, 0.23 * z, 0.001],
    ]);
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.3999,
      h = 0.42 + i * 0.022;
    const x = (0.345 - 0.024 * i) * cos(a),
      z = (0.28 - 0.019 * i) * sin(a);
    const u = 0.01 + i * 0.018;
    bough([
      [0.04 + (h - 0.44) * 0.42, h, 0, 0.028],
      [u + x * 0.52, h + 0.088, z * 0.52, 0.021],
      [u + x * 0.83, h + 0.115, z * 0.81, 0.016],
      [u + x, h + 0.19, z, 0.009],
    ]);
    for (let j = -1; j <= 1; j++) {
      const cx = u + x + 0.097 + j * 0.081,
        cz = z + 0.074 * j,
        cy = h + 0.245 + 0.057 * rnd();
      bough([
        [u + x * 0.83, h + 0.115, z * 0.81, 0.013],
        [u + x, h + 0.19, z, 0.008],
        [cx, cy, cz, 0.002],
      ]);
      const tone = rnd() < 0.15 ? 0xbb722d : rnd() < 0.45 ? 0x9d9b37 : 0x677b39;
      for (let l = 0; l < 22; l++) {
        const t = rnd() * tau,
          size = 0.019 + rnd() * 0.032,
          f = Math.sqrt(rnd());
        const q = cx + 0.172 * f * cos(t),
          r = cz + 0.116 * f * sin(t),
          y = cy + 0.115 * (1 - f * f) + rnd() * 0.053;
        const base = color(tone, 0.45 + 0.3 * rnd()),
          tip = color(tone, 1.25 + rnd() * 0.38);
        const v = point(q - size, y - 0.042, r, base);
        point(q, y, r + size, tip);
        point(q, y + 0.013, r - size, tip);
        point(q + size * 1.5, y + 0.021, r, tip);
        sheet(v, v + 1, v + 2, v + 3);
      }
    }
  }
  return finish();
}

// Jointed basalt pillars and sedimentary rock faces share a split bevel.
function outcrop(rnd, theme) {
  const { point, rings, finish } = sculpture(rnd);
  const basalt = theme === 5,
    n = basalt ? 6 : 11;
  const hue = [0x50465f, 0x796148, 0x383744, 0x5c5256, 0x575845, 0x665447][
    theme - 3
  ];
  const edge = [0x639285, 0xb2a955, 0x837677, 0x938879, 0x72a635, 0x89913d][
    theme - 3
  ];
  const rows = basalt
    ? [
        [-0.21, 1.03],
        [0.36, 1],
        [0.389, 0.95],
        [0.408, 1],
        [0.78, 1],
        [0.83, 0.98],
        [0.92, 0.98],
        [0.995, 0.83],
        [1, 0],
      ]
    : [
        [-0.21, 0.72],
        [0.1, 1],
        [0.49, 0.87],
        [0.53, 0.84],
        [0.57, 0.91],
        [0.76, 0.87],
        [0.92, 0.66],
        [1, 0.38],
        [1, 0],
      ];
  const radii = Array.from({ length: n }, () => 0.82 + 0.21 * rnd());
  const phase = rnd() * tau;
  rings(n, rows.length, (j, k, a) => {
    const [h, r] = rows[j];
    const w = r * radii[k] * (1 + (rnd() - 0.5) * (basalt ? 0.03 : 0.26));
    const dx = w * cos(a),
      dz = w * sin(a);
    const v = h + 0.088 * dx + 0.053 * dz + 0.042 * r * sin(a * 3 + phase);
    return point(
      dx + 0.13 * h,
      v,
      dz,
      color(
        j > 6 ? edge : basalt && j === 2 ? 0xc24223 : hue,
        0.53 + h * 0.39 + rnd() * 0.24,
      ),
    );
  });
  const geo = finish().toNonIndexed();
  geo.computeVertexNormals();
  return geo;
}

function tussock(rnd, theme) {
  const { point, sheet, finish } = sculpture(rnd);
  const base = [0x253944, 0x60532c, 0x311e28, 0x5c5256, 0x18442c, 0x454020][
    theme - 3
  ];
  const tips = [0x66cbb0, 0xe5c267, 0xff6b37, 0x938879, 0x86ce4a, 0xc7b04d][
    theme - 3
  ];
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4,
      d = 0.42 * rnd(),
      h = 0.52 + 0.48 * rnd(),
      s = sin(a),
      c = cos(a);
    const l = (theme === 4 ? 0.034 : 0.072) * (0.4 + 0.6 * rnd());
    const gain = 0.51 + rnd() * 0.61;
    const v = point(c * d - l * s, -0.07, s * d + l * c, color(base));
    point(c * d + l * s, -0.07, s * d - l * c, color(base));
    point(
      c * d * 1.5 - l * s,
      h * 0.62,
      s * d * 1.5 + l * c,
      color(tips, gain * 0.54),
    );
    point(
      c * d * 1.5 + l * s,
      h * 0.62,
      s * d * 1.5 - l * c,
      color(tips, gain * 0.46),
    );
    point(c * (d * 2 + 0.17), h, s * (d * 2 + 0.17), color(tips, gain));
    sheet(v, v + 1, v + 2, v + 3);
    sheet(v + 2, v + 3, v + 4, v + 4);
  }
  return finish();
}

function grain(organic) {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      z = Math.floor(i / n);
    const a = (x * tau) / n,
      b = (z * tau) / n;
    const p =
      sin(4 * a + 3 * b) * cos(6 * b - 2 * a) + 0.62 * sin(19 * a + 18 * b);
    const rib = organic
      ? sin(a * 28 + 2 * sin(3 * b) + p)
      : sin(b * 23 + 1.6 * sin(2 * a + sin(b)) + p);
    const grit = (Math.imul(i, 2654435761) ^ Math.imul(i * i, 15311)) >>> 0;
    const value = organic
      ? 219 + 13 * p + 12 * rib + 17 * (grit / 2147483648 - 1)
      : 193 + 21 * p + 15 * rib + 46 * (grit / 2147483648 - 1);
    data.fill(Math.min(255, value), 4 * i, 4 * i + 3);
    data[4 * i + 3] = 255;
  }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

function grove(scene, variants, wind, bend, shadows = true) {
  const groups = variants.map(() => []);
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.87,
    side: T.DoubleSide,
  });
  if (shadows) {
    // Object-space striation follows the mesh as the crown moves. A shared
    // height map gives the exposed stone a rough, chipped surface up close.
    m.map = grain(bend !== 0);
    if (!bend) {
      m.bumpMap = m.map;
      m.bumpScale = 0.095;
    }
    for (const geo of variants) {
      const pos = geo.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uv[2 * i] = (pos.getX(i) + 0.69 * pos.getZ(i)) * (bend ? 2.7 : 0.65);
        uv[2 * i + 1] = pos.getY(i) + 0.23 * pos.getZ(i) - 0.11 * pos.getX(i);
      }
      geo.setAttribute("uv", new T.BufferAttribute(uv, 2));
    }
  }
  // Gusts travel across each swath. Roots are anchored by local height.
  function breeze(shader) {
    shader.uniforms.gust = wind;
    shader.uniforms.flex = { value: bend };
    shader.vertexShader =
      "uniform vec2 gust; uniform float flex;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      float a = .61*instanceMatrix[3].x + .42*instanceMatrix[3].z;
      float sw = gust.x*1.67 - a;
      vec2 dir = vec2(1., .22*sin(sw+a));
      float load = (.35+gust.y)*(.6+.32*sin(sw)+.12*sin(3.1*sw+a));
      float tip = max(position.y,0.);
      vec2 lean = dir*flex*tip*tip*load;
      transformed.xz += vec2(dot(lean,normalize(instanceMatrix[0].xz)),dot(lean,normalize(instanceMatrix[2].xz)));
      transformed.y -= .24*dot(lean,lean);`,
      );
  }
  if (bend) m.onBeforeCompile = breeze;
  if (variants[0].userData.spores) {
    m.onBeforeCompile = (shader) => {
      breeze(shader);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * .52 * smoothstep(.82,1.15,max(vColor.g,vColor.r));",
      );
    };
  }
  let seq = 0;
  return {
    plant(x, y, z, w, h, d, angle, gain = 1) {
      groups[Math.floor(((seq++ * 0.61803398875) % 1) * groups.length)].push([
        x,
        y,
        z,
        w,
        h,
        d,
        angle,
        gain,
      ]);
    },
    finish() {
      const obj = new T.Object3D();
      for (const [i, group] of groups.entries()) {
        if (!group.length) continue;
        const mesh = new T.InstancedMesh(variants[i], m, group.length);
        mesh.castShadow = shadows;
        mesh.receiveShadow = true;
        if (bend && shadows) {
          mesh.customDepthMaterial = new T.MeshDepthMaterial({
            depthPacking: T.RGBADepthPacking,
            side: T.DoubleSide,
          });
          mesh.customDepthMaterial.onBeforeCompile = breeze;
        }
        group.forEach(([x, y, z, w, h, d, a, g], id) => {
          obj.position.set(x, y, z);
          obj.rotation.y = a;
          obj.scale.set(w, h, d);
          obj.updateMatrix();
          mesh.setMatrixAt(id, obj.matrix);
          mesh.setColorAt(id, new T.Color(g, g, g));
        });
        scene.add(mesh);
      }
    },
  };
}

function basin(scene, theme, X, Z, wind) {
  // Only the shoreline can show through the raised land. Keep the centre
  // empty so that digging a trench or a crater never reveals molten rock.
  const lava = theme === 5;
  const surface = new T.MeshStandardMaterial({
    color: lava ? 0x754035 : theme === 3 ? 0x247974 : 0x488078,
    roughness: lava ? 0.58 : 0.17,
    metalness: 0.32,
  });
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.clockWind = wind;
    shader.uniforms.molten = { value: lava };
    shader.vertexShader =
      "varying vec2 basinCoord;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      basinCoord=(modelMatrix*vec4(transformed,1.)).xz;`,
      );
    shader.fragmentShader =
      "uniform vec2 clockWind; uniform bool molten; varying vec2 basinCoord;\n" +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
      float t=clockWind.x;
      vec2 p=basinCoord;
      float wave=sin(2.5*p.y-.61*t+sin(3.*p.x));
      if(molten) {
        p+=.13*vec2(wave,cos(p.x*2.1+wave-.45*t));
        float heat=abs(sin(2.4*p.x+wave)+sin(4.3*p.y-.3*t)+.31*cos(9.*p.x+2.*p.y));
        float cracks=1.-smoothstep(.015,.58,heat);
        totalEmissiveRadiance+=mix(vec3(.12,.006,.003),vec3(2.3,.41,.025),cracks)+vec3(1.,.69,.13)*pow(cracks,6.);
      } else {
        float ripple=sin(p.y*14.+wave*2.+2.*t)+.46*cos(p.x*7.-wave+1.4*t)
          +.27*cos(p.y*35.+sin(p.x*8.+t)+2.4*t);
        float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
        totalEmissiveRadiance += vec3(.12,.22,.28)*(.17+fresnel+.14*ripple);
        totalEmissiveRadiance += vec3(.17,.28,.28)*smoothstep(1.26,1.7,ripple);
      }`,
      );
  };
  for (const side of [-1, 1])
    for (const alongX of [true, false]) {
      const geo = new T.PlaneGeometry(
        alongX ? 18 : 2 * X,
        alongX ? 2 * Z + 36 : 18,
      );
      const pool = new T.Mesh(geo, surface);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(
        alongX ? side * (X + 9) : 0,
        -0.16,
        alongX ? 0 : side * (Z + 9),
      );
      pool.receiveShadow = true;
      scene.add(pool);
    }
}
// Atmospheric collectors still turn in the wind long after the crews left.
function collector(
  { scene, box, cyl, mesh, steel, dark, brass },
  x,
  z,
  lit,
  rotors,
) {
  box(x, 0.12, z, 1.94, 0.24, 1.94, dark);
  cyl(x, 0.26, z, 0.96, 0.17, steel);
  cyl(x, 1, z, 0.69, 1.46, dark);
  for (let j = 0; j < 12; j++) {
    const a = (tau * j) / 12,
      dx = sin(a),
      dz = cos(a);
    box(
      x + dx * 0.695,
      0.93,
      z + dz * 0.695,
      0.28,
      1.23,
      0.116,
      steel,
    ).rotation.y = a;
    if (!(j % 3)) {
      box(
        x + dx * 0.816,
        0.68,
        z + dz * 0.816,
        0.24,
        0.86,
        0.28,
        brass,
      ).rotation.y = a;
      box(
        x + dx * 0.828,
        1.14,
        z + dz * 0.828,
        0.159,
        0.07,
        0.187,
        lit,
      ).rotation.y = a;
    }
  }
  for (let i = 0; i < 3; i++)
    cyl(x, 1.54 + i * 0.111, z, 0.747, 0.043, i === 1 ? lit : brass);
  cyl(x, 1.85, z, 0.82, 0.14, steel);
  cyl(x, 2.01, z, 0.55, 0.24, dark);
  cyl(x, 2.15, z, 0.39, 0.087, brass);
  cyl(x, 2.35, z, 0.078, 0.41, steel);
  const rotor = new T.Group();
  rotor.position.set(x, 2.47, z);
  scene.add(rotor);
  for (let k = 0; k < 6; k++) {
    const a = (k * tau) / 6;
    const blade = mesh(
      new T.BoxGeometry(0.15, 0.04, 0.61),
      steel,
      0.46 * sin(a),
      0,
      0.46 * cos(a),
      rotor,
    );
    blade.rotation.order = "YXZ";
    blade.rotation.y = a;
    blade.rotation.z = 0.51;
  }
  rotors.push(rotor);
  cyl(x, 2.49, z, 0.19, 0.22, brass);
  cyl(x, 2.626, z, 0.126, 0.084, lit);
  mesh(
    new T.TorusGeometry(0.819, 0.038, 6, 36),
    brass,
    x,
    2.47,
    z,
    null,
  ).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4;
    cyl(x + sin(a) * 0.82, 2.17, z + cos(a) * 0.82, 0.041, 0.61, steel);
  }
}

export function ecology(options) {
  const { scene, X, Z, theme, walls, features, rnd, elevation, mat, lit } =
    options;
  const woodland = theme === 7 || theme === 8,
    jungle = theme === 7;
  const fungus = theme === 3,
    grass = theme === 4,
    lava = theme === 5;
  const rock = mat(
    fungus ? 0x4c485a : grass || woodland ? 0x705c41 : 0x322f3b,
    0.09,
  );
  const light = mat(
    fungus ? 0x678979 : grass || woodland ? 0xb29f6d : 0x786763,
    0.03,
  );
  const signal = lit(
    fungus ? 0x77ffe1 : grass || woodland ? 0xffdb83 : 0xff6244,
  );
  const wind = { value: new T.Vector2(0, 1) };
  const rotors = [];
  const formations = grove(
    scene,
    Array.from({ length: 5 }, () => outcrop(rnd, theme)),
    wind,
    0,
  );
  const tufts = grove(
    scene,
    Array.from({ length: 3 }, () => tussock(rnd, theme)),
    wind,
    grass ? 0.36 : 0.15,
    false,
  );
  const trees = lava
    ? null
    : grove(
        scene,
        Array.from({ length: 3 }, (_, i) =>
          fungus
            ? mushroom(rnd, i)
            : woodland
              ? hardwood(rnd, jungle, i)
              : windTree(rnd),
        ),
        wind,
        fungus ? 0.022 : woodland ? 0.031 : 0.059,
      );
  const shrubs = woodland
    ? grove(
        scene,
        Array.from({ length: 3 }, () => understory(rnd, jungle)),
        wind,
        0.12,
        false,
      )
    : null;
  basin(scene, theme, X, Z, wind);
  const spores = [];
  function crown(x, y, z, h, w = h) {
    if (!trees) return;
    trees.plant(
      x,
      y,
      z,
      w,
      h,
      w,
      grass ? rnd() * 0.92 - 0.46 : rnd() * tau,
      0.81 + 0.37 * rnd(),
    );
    if (fungus && h > 1.6)
      for (let j = 0; j < 15; j++)
        spores.push(
          x + (rnd() - 0.5) * w,
          y + rnd() * h,
          z + (rnd() - 0.5) * w,
        );
  }
  function tuft(x, z, h) {
    const y = elevation(x, z);
    if (y < -0.12) return;
    if (shrubs && h > 0.15) {
      shrubs.plant(
        x,
        y,
        z,
        h,
        h * (jungle ? 1.47 : 1.14),
        h,
        tau * rnd(),
        0.64 + 0.59 * rnd(),
      );
    } else
      tufts.plant(x, y - 0.011, z, h, h, h, tau * rnd(), 0.66 + 0.63 * rnd());
  }
  for (const [i, [x, z, a, b]] of walls.entries()) {
    const kind = features[i];
    if (kind === "ravine" || kind === "water" || kind === "wreck") continue;
    if (a === b && kind === "structure") {
      collector(options, x, z, signal, rotors);
      continue;
    }
    const short = Math.min(a, b),
      long = Math.max(a, b);
    const groveWall =
      kind === "grove" || ((fungus || woodland) && kind === "ridge");
    const count = Math.max(3, Math.ceil(long * 2.35));
    for (let j = 0; j < count; j++) {
      const t = (2 * j + 1) / count - 1,
        extent = long / count;
      const v = (rnd() - 0.5) * short * 0.25;
      const u = x + (a > b ? long * t : v),
        w = z + (a > b ? v : long * t);
      const height =
        (groveWall ? 0.52 : lava ? 2.17 : 1.51) * (0.63 + 0.72 * rnd());
      formations.plant(
        u,
        0,
        w,
        a > b ? extent * 1.41 : Math.min(short, extent * 1.9),
        height,
        a > b ? Math.min(short, extent * 1.9) : extent * 1.41,
        0.7 * rnd(),
        0.78 + 0.36 * rnd(),
      );
      for (const sign of [-1, 1]) {
        const off = short * 0.62 * sign,
          r = extent * (0.72 + 0.48 * rnd());
        formations.plant(
          u + (a > b ? 0 : off),
          0,
          w + (a > b ? off : 0),
          r,
          height * (0.15 + 0.48 * rnd()),
          Math.min(short * 0.55, r),
          rnd() * tau,
          0.67 + 0.59 * rnd(),
        );
      }
      if (lava && height > 1.8)
        for (let j = 0; j < 7; j++)
          spores.push(u + rnd() - 0.5, rnd() * height, w + rnd() - 0.5);
    }
    if (groveWall) {
      crown(x, 0, z, grass ? 3.28 : woodland ? 4.35 : 3.62, short * 2.48);
      if (fungus)
        for (const sign of [-1, 1]) {
          const u = x + (a > b ? sign * a * 0.65 : 0),
            v = z + (a > b ? 0 : sign * b * 0.65);
          crown(u, 0, v, 1.36 + 0.72 * rnd(), short * 1.26);
        }
    }
    for (let j = 0; j < 36; j++) {
      const t = tau * rnd(),
        u = x + a * cos(t) * 0.94,
        v = z + b * sin(t) * 0.94;
      const r = 0.113 + 0.174 * rnd();
      if (j % 3 === 0)
        formations.plant(u, 0, v, r, r * (1 + 1.16 * rnd()), r, t);
      else if (fungus && j % 6 === 1) crown(u, 0, v, 0.19 + 0.58 * rnd());
      else tuft(u, v, r * (woodland ? 3.15 : 1.7));
    }
  }

  // Irregular colonies extend the visible ground beyond the tactical grid.
  // Short saplings near the grid preserve open views without camera-based fading.
  const scale = Math.pow((X + Z) / 26, 0.72);
  function margin(distance) {
    const side = rnd() < 0.5 ? -1 : 1;
    return rnd() < X / (X + Z)
      ? [(rnd() * 2 - 1) * (X + distance), side * (Z + distance)]
      : [side * (X + distance), (rnd() * 2 - 1) * (Z + distance)];
  }
  for (let j = 0; j < Math.ceil((woodland ? 162 : 66) * scale); j++) {
    const depth = 2 + rnd() ** 1.3 * 20;
    const [x, z] = margin(depth);
    const lane = Math.min(1, Math.min(Math.abs(x), Math.abs(z)) / 5);
    const h = Math.min(1 + depth * 0.44, 2 + rnd() * 6) * (0.38 + 0.62 * lane);
    const y = elevation(x, z);
    if (y < -0.12) continue;
    if (!lava && (woodland || j % 3 !== 0)) {
      crown(
        x,
        y - 0.12,
        z,
        h * (woodland ? Math.min(1.48, 0.69 + depth * 0.052) : 1),
      );
      if (fungus)
        for (let i = 0; i < 3; i++) {
          const u = x + cos(i * 2.4) * h * 0.31,
            v = z + sin(i * 2.4) * h * 0.31;
          if (elevation(u, v) > -0.13)
            crown(u, elevation(u, v) - 0.1, v, h * (0.2 + 0.38 * rnd()));
        }
    }
    for (let i = 0; i < (lava ? 9 : 4); i++) {
      const u = x + rnd() * 3 - 1.5,
        v = z + rnd() * 3 - 1.5;
      const w = 0.38 + rnd() * 0.89;
      formations.plant(
        u,
        elevation(u, v) - 0.21,
        v,
        w,
        h * (lava ? 0.76 : 0.28) * (0.29 + 0.92 * rnd()),
        w * 0.86,
        rnd() * tau,
        0.61 + 0.49 * rnd(),
      );
    }
  }
  for (let j = 0; j < Math.ceil((grass ? 330 : 144) * scale); j++) {
    const [x, z] = margin(0.45 + rnd() * 10);
    const h = 0.27 + rnd() * (grass ? 0.88 : woodland ? 1.34 : 0.42);
    for (let k = 0; k < (grass ? 10 : 6); k++) {
      const u = x + (rnd() - 0.5) * 3.9,
        v = z + (rnd() - 0.5) * 3.9;
      if (Math.abs(u) > X || Math.abs(v) > Z)
        tuft(u, v, h * (0.5 + 0.6 * rnd()));
    }
  }
  for (let j = 0; j < X * Z * (grass ? 1.32 : 0.67); j++) {
    const x = X * (2 * rnd() - 1),
      z = Z * (2 * rnd() - 1);
    if (rnd() < 0.38 + 0.23 * sin(x * 0.85 + sin(z)) * cos(z * 0.67)) continue;
    const h = 0.036 + (grass ? 0.166 : 0.104) * rnd();
    tuft(x, z, h);
    if (grass) tuft(x + 0.15, z + 0.08, h * 0.72);
  }
  formations.finish();
  trees?.finish();
  tufts.finish();
  shrubs?.finish();
  if (spores.length) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(spores, 3));
    const specks = new T.PointsMaterial({
      color: lava ? 0xff9a43 : 0x80ffed,
      size: 0.044,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    specks.onBeforeCompile = (shader) => {
      shader.uniforms.breeze = wind;
      shader.vertexShader =
        "uniform vec2 breeze; varying float radiance;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        float age=fract(position.y+.23*breeze.x);
        transformed.x+=age*breeze.y*.61+.15*sin(breeze.x+position.z*3.);
        transformed.y+=age*1.64;
        radiance=sin(3.14159*age);`,
        );
      shader.fragmentShader =
        "varying float radiance;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n diffuseColor.a *= radiance;",
        );
    };
    scene.add(new T.Points(geo, specks));
  }
  return {
    light,
    rock,
    updateTrees(camera, t, strength) {
      const dt = Math.min(0.1, t - wind.value.x);
      wind.value.set(t, strength);
      for (const rotor of rotors)
        rotor.rotation.y += dt * (0.55 + 2.8 * strength);
    },
  };
}

// Folded blades follow a curved midrib. The outer edges droop below the
// central spine so individual leaves pick up light as they bend in a gust.
function frond(
  { point, sheet },
  x,
  y,
  z,
  a,
  length,
  width,
  rise,
  dip,
  hue,
  steps = 5,
) {
  const c = cos(a),
    s = sin(a);
  for (let j = 0; j <= steps; j++) {
    const t = j / steps,
      w = width * (0.025 + sin(Math.PI * t) ** 0.72);
    const h = y + rise * t - dip * t * t;
    const u = x + length * t * c,
      v = z + length * t * s;
    const gain = 0.35 + 0.8 * t;
    const i = point(
      u + w * s,
      h - w * 0.39,
      v - w * c,
      color(hue, 0.85 * gain),
    );
    point(u, h, v, color(hue, 1.25 * gain));
    point(u - w * s, h - w * 0.56, v + w * c, color(hue, gain));
    if (j) {
      sheet(i - 3, i - 2, i, i + 1);
      sheet(i - 2, i - 1, i + 1, i + 2);
    }
  }
}

function hardwood(rnd, jungle, variant) {
  const plant = sculpture(rnd),
    { bough, point, sheet } = plant;
  const bark = jungle ? 0x5e4631 : [0x67442b, 0xa99a76, 0x513824][variant];
  const lean = 0.076 * (rnd() - 0.5);
  bough(
    [
      [0, -0.09, 0, 0.135],
      [0, 0.024, 0, 0.078],
      [0.014, 0.14, -0.011, 0.055],
      [-0.016, 0.34, 0, 0.043],
      [lean, 0.51, 0.016, 0.038],
      [0.02, 0.66, 0, 0.029],
      [0.01, 0.82, 0, 0.013],
      [0.034, 0.94, 0, 0.002],
    ],
    bark,
    13,
  );
  for (let j = 0; j < 7; j++) {
    const angle = 2.4 * j,
      c = cos(angle),
      s = sin(angle);
    bough(
      [
        [0.012, jungle ? 0.28 : 0.134, 0, 0.026],
        [0.078 * c, 0.074, 0.078 * s, 0.032],
        [0.15 * c, 0.021, 0.15 * s, 0.018],
        [0.188 * c, -0.01, 0.188 * s, 0.004],
      ],
      bark,
      6,
    );
  }
  const clusters = jungle ? 10 : 13;
  for (let j = 0; j < clusters; j++) {
    const a = j * 2.399 + 0.21 * rnd(),
      f = j / clusters;
    const h = 0.29 + 0.48 * f,
      L = 0.285 - 0.18 * f + 0.045 * rnd();
    const x = cos(a) * L,
      z = sin(a) * L,
      y = h + 0.167 + 0.088 * rnd();
    bough(
      [
        [0, h, 0, 0.021],
        [x * 0.42, h + 0.082, z * 0.42, 0.018],
        [x * 0.79, y - 0.077, z * 0.79, 0.012],
        [x, y, z, 0.004],
      ],
      bark,
      6,
    );
    if (jungle) {
      for (let i = 0; i < 9; i++) {
        const angle = tau * (i / 9) + a;
        const hue = [0x3a863c, 0x729c33, 0x16613c][(i + j + variant) % 3];
        const l = 0.107 + 0.117 * rnd();
        frond(
          plant,
          x,
          y,
          z,
          angle,
          l,
          0.041 + 0.02 * rnd(),
          l * (1 + rnd()),
          1.47 * l,
          hue,
          4,
        );
      }
      if (j % 2 === 0) {
        const nodes = [];
        const length = 0.25 + 0.19 * rnd();
        for (let k = 0; k <= 12; k++) {
          const t = k / 12,
            u = x + 0.017 * sin(t * 8),
            v = z + 0.018 * (1 - cos(t * 8)),
            dy = y - length * t;
          nodes.push([u, dy, v, 0.0045 - 0.003 * t]);
          if (k % 2)
            frond(
              plant,
              u,
              dy,
              v,
              a + k * 1.5,
              0.036,
              0.013,
              0.003,
              0.042,
              0x70a52e,
              2,
            );
        }
        bough(nodes, 0x485a20, 4);
      }
    } else {
      const hue = [0x81903c, 0xa64c1e, 0x497134][variant];
      for (let k = 0; k < 3; k++) {
        const angle = a + k * 2.09;
        const u = x + cos(angle) * 0.09,
          v = z + sin(angle) * 0.09,
          e = y + 0.07 * rnd();
        bough(
          [
            [x * 0.79, y - 0.077, z * 0.79, 0.009],
            [x, y, z, 0.006],
            [u, e, v, 0.002],
          ],
          bark,
          4,
        );
        for (let i = 0; i < 19; i++) {
          const t = rnd() * tau,
            dist = Math.sqrt(rnd()),
            dx = u + 0.124 * cos(t) * dist,
            dz = v + 0.116 * sin(t) * dist;
          const dy = e + 0.1 * (1 - dist * dist) + 0.032 * rnd();
          const w = 0.036 + rnd() * 0.025;
          const tone = (i + j) % 6 === 0 ? 0xd79238 : hue;
          const bright = color(tone, 0.82 + 0.58 * rnd()),
            shadow = color(tone, 0.33 + 0.21 * rnd());
          const sx = w * cos(t),
            sz = w * sin(t);
          const root = point(dx - sx, dy - 0.018, dz - sz, shadow);
          point(dx + sz * 0.75, dy + 0.022, dz - sx * 0.75, bright);
          point(dx - sz * 0.75, dy + 0.012, dz + sx * 0.75, bright);
          point(
            dx + sx * 1.35,
            dy + 0.05 * (rnd() - 0.5),
            dz + sz * 1.35,
            shadow,
          );
          sheet(root, root + 2, root + 1, root + 3);
        }
      }
    }
  }
  return plant.finish();
}

function understory(rnd, jungle) {
  const plant = sculpture(rnd);
  for (let j = 0; j < 13; j++) {
    const l = 0.29 + rnd() * 0.47;
    const hue =
      jungle && j === 7
        ? 0xea6429
        : jungle
          ? [0x80bc29, 0x1c7841, 0x59a83a][j % 3]
          : [0xb2a538, 0x5c7c26, 0x607738][j % 3];
    frond(
      plant,
      0,
      -0.04,
      0,
      j * 2.399,
      l,
      jungle ? 0.15 : 0.08,
      0.96 + rnd() * 0.43,
      0.36 + l * 0.79,
      hue,
      5,
    );
  }
  return plant.finish();
}
