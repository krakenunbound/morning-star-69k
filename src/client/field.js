import * as T from "three";
import { fortifications } from "./fortifications";
export { fieldHeight } from "./fortifications";
export function orkGear(body, i) {
  const gear = new T.Group();
  body.add(gear);
  const iron = new T.MeshStandardMaterial({ color: 0x41464a }),
    brass = new T.MeshStandardMaterial({ color: 0xd8963b }),
    red = new T.MeshStandardMaterial({ color: 0x9a2c13 });
  function mount(geo, m, x, y, z, angle = 0) {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.x = angle;
    gear.add(o);
    return o;
  }
  if (i === 4) {
    for (let j = -1; j <= 1; j++)
      mount(
        new T.ConeGeometry(0.115, 0.56, 6),
        brass,
        0.78 + j * 0.24,
        2.38,
        -0.16,
      ).rotation.z = -j * 0.37;
  } else if (i === 5) {
    mount(
      new T.CylinderGeometry(0.078, 0.078, 0.42, 12),
      iron,
      0.18,
      1.32,
      0.44,
      Math.PI / 2,
    );
    mount(
      new T.CylinderGeometry(0.069, 0.069, 0.04, 12),
      red,
      0.18,
      1.32,
      0.66,
      Math.PI / 2,
    );
    mount(new T.BoxGeometry(0.17, 0.12, 0.12), brass, 0.18, 1.24, 0.42);
  } else if (i === 6) {
    for (let j = 0; j < 7; j++)
      mount(
        new T.CylinderGeometry(0.053, 0.053, 0.26, 9),
        brass,
        -0.29 + j * 0.09,
        1.41 - j * 0.06,
        -0.35,
      ).rotation.z = -0.5;
    mount(new T.BoxGeometry(0.66, 0.54, 0.35), iron, 0, 1.14, -0.245);
  } else {
    for (let s of [-1, 1]) {
      mount(
        new T.CylinderGeometry(0.16, 0.16, 0.85, 12),
        red,
        s * 0.18,
        1.22,
        -0.35,
      );
      for (let y of [0.98, 1.46])
        mount(
          new T.CylinderGeometry(0.177, 0.177, 0.066, 12),
          iron,
          s * 0.18,
          y,
          -0.35,
        );
      mount(
        new T.CylinderGeometry(0.058, 0.058, 0.14, 10),
        brass,
        s * 0.18,
        1.69,
        -0.35,
      );
    }
  }
  // The supplied Orks are single printable shells. Weight the upper body
  // by height, with a fixed stance below the belt.
  const bend = { value: new T.Vector2() };
  const deform = (shader) => {
    shader.uniforms.bend = bend;
    shader.vertexShader =
      "uniform vec2 bend;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 float w=smoothstep(.62,1.64,position.y);
 float a=w*bend.x;
 transformed.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xz;
 transformed.z+=bend.y*w*(position.y-.58);
 transformed.y-=bend.y*w*position.z;`,
      );
  };
  body.material.onBeforeCompile = deform;
  body.customDepthMaterial = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
  });
  body.customDepthMaterial.onBeforeCompile = deform;
  body.userData.drive = (t, k, m) => {
    const a = 0.093 * Math.sin(t * 1.41) + 0.11 * m * Math.sin(t * 25),
      b = 0.039 * Math.sin(t * 2.42) - k * 0.17 + m * 0.13;
    bend.value.set(a, b);
    gear.rotation.set(b, a, 0, "YXZ");
    gear.position.z = -0.58 * b;
  };
}
export function fieldWorks({
  scene,
  g,
  floor,
  grid,
  wear,
  box,
  cyl,
  mat,
  mesh,
  texture,
  rnd,
  land,
  steel,
  dark,
  brass,
}) {
  const soil = mat(0x654e3c, 0.03);
  const fronds = [];
  const plants = [],
    waterTime = { value: 0 };
  const animate = fortifications({ scene, g, floor, grid, wear, texture, rnd });
  // In siege games the bases are inland. Find the crossings between water segments.
  const crossings = g.walls
    .filter((_, i) => g.features[i] === "water")
    .slice(0, 3)
    .map(([, z, , d]) => z + d + 2.35);
  if (g.scene === 1) {
    // Date palms along the river approaches, beyond the playable banks.
    const leaf = new T.MeshStandardMaterial({
      side: T.DoubleSide,
      roughness: 1,
      vertexColors: true,
    });
    for (let j = 0; j < 12; j++) {
      const x = (j % 2 ? 1 : -1) * (2.5 + rnd() * 4.5),
        z = (j % 4 < 2 ? 1 : -1) * (g.size[1] / 2 + 2 + rnd() * 7);
      const h = 2.15 + rnd() * 3.1,
        y = land.elevation(x, z);
      mesh(
        new T.CylinderGeometry(0.109, 0.205, h + 0.2, 9),
        soil,
        x,
        y + h / 2 - 0.1,
        z,
        null,
      );
      for (let k = 1; k < 10; k++)
        cyl(x, y + h * k * 0.1, z, 0.218 - k * 0.009, 0.054, dark);
      const vertices = [],
        colors = [];
      for (let k = 0; k < 15; k++) {
        const a = k * 2.4,
          dx = Math.sin(a),
          dz = Math.cos(a),
          l = 1.34 + rnd() * 1.04,
          rise = 0.47 + rnd() * 0.83;
        const point = (f, w) => [
          dx * f * l + dz * w,
          Math.sin(f * 2.5) * rise -
            f * f * 1.46 +
            Math.min(0, -Math.abs(w) * 0.61),
          dz * f * l - dx * w,
        ];
        const c = new T.Color(k % 2 ? 0x63772b : 0x344f2a);
        for (let step = 0; step < 16; step++) {
          const f = step / 16;
          for (let sign of [-1, 1]) {
            const w = sign * (0.05 + 0.28 * Math.sin(f * Math.PI));
            vertices.push(
              ...point(f, 0),
              ...point(f + 0.074, 0),
              ...point(f + 0.11, w),
              ...point(f, 0),
              ...point(f + 0.11, w),
              ...point(f + 0.041, w * 0.92),
            );
            for (let q = 0; q < 6; q++) colors.push(...c.toArray());
          }
        }
      }
      const leaves = new T.BufferGeometry();
      leaves.setAttribute(
        "position",
        new T.Float32BufferAttribute(vertices, 3),
      );
      leaves.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      leaves.computeVertexNormals();
      const crown = mesh(leaves, leaf, x, y + h, z);
      crown.castShadow = false;
      fronds.push(crown);
    }
    const water = new T.ShaderMaterial({
      uniforms: { clock: waterTime },
      vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float clock;
 float field(vec2 v){
   v.y+=clock*.83;
   v.x+=.12*sin(2.*v.y+v.x*5.+clock);
   return sin(v.y*13.+2.*v.x+sin(7.*v.x-clock))*.53+cos(v.y*31.-v.x*7.+1.41*clock)*.29+sin(60.*v.y+13.*v.x+.7*clock)*.18;
 }
 void main(){
   float w=field(p),bank=smoothstep(.54,1.46,abs(p.x)+.12*w);
   vec3 n=normalize(vec3(.65*(w-field(p+vec2(.028,0.))),1.,.42*(w-field(p+vec2(0.,.024)))));
   vec3 v=normalize(cameraPosition-vec3(p.x,-.14,-p.y)), r=reflect(-v,n);
   vec3 c=mix(vec3(.025,.194,.24),vec3(.17,.54,.47),bank*.87+.11*w);
   c+=vec3(.29,.35,.33)*pow(1.-max(0.,dot(n,v)),2.);
   c+=vec3(.87,.76,.52)*pow(max(0.,dot(r,normalize(vec3(-.45,.81,.4)))),42.);
   c=mix(c,vec3(.7,.88,.81),bank*smoothstep(.3,.9,w)*.78);
   gl_FragColor=vec4(c,1.);}`,
    });
    const river = mesh(
      new T.PlaneGeometry(3.25, g.size[1] + 28),
      water,
      0,
      -0.14,
      0,
    );
    river.rotation.x = -Math.PI / 2;
    river.castShadow = false;
    for (const z of crossings) {
      box(0, -0.15, z, 3.8, 0.28, 4.7, dark);
      for (let j = -7; j <= 7; j++)
        box(j * 0.25, -0.003, z, 0.232, 0.014, 4.62, soil);
      for (let s of [-1, 1]) {
        box(0, 0.17, z + s * 2.31, 3.86, 0.3, 0.115, steel);
        for (let j = -2; j <= 2; j++)
          box(j * 0.9, 0.29, z + s * 2.31, 0.142, 0.54, 0.17, brass);
      }
    }
  }
  // Bunched grasses, river reeds and sparse desert scrub.
  if (g.scene === 1 || g.scene === 2) {
    const [width, height] = g.size;
    const blades = [],
      colors = [];
    for (let j = 0; j < 290; j++) {
      const s = j % 2 ? 1 : -1;
      let x = s * (width / 2 + 0.4 + rnd() * 6),
        z = (rnd() - 0.5) * (height + 10);
      if (j % 4 < 2) {
        x = (rnd() - 0.5) * width;
        z = s * (height / 2 + 0.3 + rnd() * 5);
      }
      if (g.scene === 1 && j % 3 === 0) {
        x = s * (1.25 + rnd() * 0.36);
        if (crossings.some((v) => Math.abs(z - v) < 2.65)) continue;
      }
      const y = land.elevation(x, z);
      const tall = j % 5 === 0;
      for (let b = 0; b < 19; b++) {
        const ang = b * 2.4,
          dx = Math.sin(ang),
          dz = Math.cos(ang),
          u = x + dx * rnd() * 0.29,
          v = z + dz * rnd() * 0.29,
          h = (0.24 + rnd() * 0.69) * (tall ? 1.47 : 0.62);
        const c = new T.Color(
          g.scene === 2 ? 0x4b6758 : tall ? 0x9d8839 : 0x737030,
        );
        blades.push(
          u - 0.045 * dz,
          y - 0.1,
          v + 0.045 * dx,
          u + 0.045 * dz,
          y - 0.1,
          v - 0.045 * dx,
          u + dx * h * 0.45,
          y + h,
          v + dz * h * 0.45,
        );
        colors.push(
          ...c.toArray(),
          ...c.toArray(),
          ...c.multiplyScalar(2.32).toArray(),
        );
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(blades, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    const m = new T.MeshBasicMaterial({
        side: T.DoubleSide,
        vertexColors: true,
      }),
      gust = { value: 0 };
    m.onBeforeCompile = (shader) => {
      shader.uniforms.phase = waterTime;
      shader.uniforms.gust = gust;
      shader.vertexShader =
        "uniform float phase, gust;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
 if(gl_VertexID%3==2)transformed.x+=gust*(.12+.14*sin(phase*2.7+position.z+position.x*.63));`,
        );
    };
    scene.add(new T.Mesh(geo, m));
    plants.push(gust);
  }
  return (t, wind) => {
    animate(t);
    waterTime.value = t;
    for (const crown of fronds) {
      crown.rotation.z =
        -wind * (0.082 + 0.065 * Math.sin(t * 1.8 + crown.position.x));
      crown.rotation.x = 0.057 * wind * Math.cos(t * 1.48 + crown.position.z);
    }
    for (const g of plants) g.value = wind;
  };
}

export function shelter(game, unit, [x, z]) {
  if (unit.mesh === "tank") return "";
  for (const [kind, [a, b, w, d]] of game.ground) {
    const u = (x - a) / w,
      v = (z - b) / d;
    if (kind === "crater" && u * u + v * v <= 1) return "Crater";
    if (kind === "trench" && Math.abs(u) <= 1 && Math.abs(v) <= 1)
      return "Trench";
  }
  return "";
}
