import * as T from "three";
export const skies = ["clear", "fog", "smoke", "rain", "storm", "snow"];
export const maps = [
  "Cinder Reach",
  "Amber Vault",
  "Frostwatch",
  "Sporefall",
  "Gale Steppe",
  "Basalt Rift",
  "Last Avenue",
  "Verdant Maw",
  "Ironwood",
  "Tidebreak",
];
export const mapNotes = [
  "Storm docks and blast furnaces. Wrecks break up the firing lanes.",
  "Three river crossings through sandstone ruins. Hold the bridges.",
  "A frozen pass between pine groves and timber bunkers.",
  "Luminous fungal groves and spore pools. Do not lick the cover.",
  "Wind-stripped grasslands with scattered trees and exposed approaches.",
  "Fractured volcanic rock around a geothermal outpost.",
  "Advance down a shattered boulevard between the towers of a ruined metropolis.",
  "Rainforest undergrowth, tangled vines and broad canopies.",
  "A temperate woodland scarred by the long war.",
  "A coastal garrison on a palm-fringed island.",
];
export const levels = ["", "Light", "Medium", "Heavy"];
export function atmosphere({
  scene,
  camera,
  sun,
  rim,
  floor,
  X,
  Z,
  scaleFactor,
  theme,
  texture,
  rnd,
  plumes,
}) {
  const sky = [
    0x34454e, 0xc48b62, 0x91adbd, 0x364758, 0xa5bbba, 0x714e49, 0x636479,
    0x54837b, 0x88a29f, 0x89cbdc,
  ][theme];
  const baseSun = [
    0xffdfae, 0xffd089, 0xffebd4, 0xc7cbff, 0xffe4ae, 0xffab77, 0xffcc9a,
    0xffeabc, 0xffd9a3, 0xffebc4,
  ][theme];
  const fog = [0x34454e, 0x9aaab1, 0x635550, 0x526675, 0x303e54, 0xb0c6d5];
  const base = new T.Color(sky),
    flashColor = new T.Color(0x9ec5e7);
  const flash = new T.DirectionalLight(0xabcfff, 0);
  flash.position.set(-5, 12, 6);
  scene.add(flash);
  const count = 31000;
  const drops = new T.BufferGeometry(),
    flakes = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(count * 6), 3),
    snow = new T.BufferAttribute(new Float32Array(count * 3), 3);
  drops.setAttribute("position", pos);
  flakes.setAttribute("position", snow);
  const rain = new T.LineSegments(
    drops,
    new T.LineBasicMaterial({
      color: 0xc0ddf5,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  const flurry = new T.Points(
    flakes,
    new T.PointsMaterial({
      color: 0xf7fcff,
      size: 0.084,
      opacity: 0.91,
      transparent: true,
      depthWrite: false,
    }),
  );
  // Transparent terrain overlays sort independently of the eye-relative particles.
  rain.renderOrder = flurry.renderOrder = 4;
  const seeds = Array.from({ length: count }, () => [
    rnd(),
    rnd(),
    rnd(),
    rnd(),
  ]);
  // World-space precipitation repeats around the eye. Fade to zero before
  // wrapping so orbiting or zooming never exposes a wall or ceiling of drops.
  const windTravel = { value: 0 };
  const drift = { value: new T.Vector2() };
  for (const obj of [rain, flurry]) {
    const snowing = obj === flurry;
    const attr = snowing ? snow : pos;
    // Speed is independent of height. Using height here collapses all the
    // droplets onto one moving plane when the faster top layer catches up.
    const speeds = new T.BufferAttribute(
      new Float32Array(snowing ? count : count * 2),
      1,
    );
    obj.geometry.setAttribute("fallSeed", speeds);
    for (let i = 0; i < count; i++) {
      const [a, b, c, v] = seeds[i];
      if (snowing) speeds.setX(i, v);
      else {
        speeds.setX(i * 2, v);
        speeds.setX(i * 2 + 1, v);
      }
      if (snowing) attr.setXYZ(i, a, b, c);
      else {
        attr.setXYZ(2 * i, a, b, c);
        attr.setXYZ(2 * i + 1, a, b, c);
      }
    }
    obj.material.onBeforeCompile = (shader) => {
      shader.uniforms.drift = drift;
      shader.uniforms.windTravel = windTravel;
      shader.vertexShader =
        `attribute float fallSeed;
        uniform vec2 drift;
        uniform float windTravel;
        varying float visibilityFactor;
        ` +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        float time = drift.x;
        float speed = .8 + .42 * fallSeed;
        // A smaller repeat volume adds nearby drops for low, close inspection views.
        float span = ${snowing ? "48." : "((gl_VertexID / 2) % 6 == 0 ? 9. : 48.)"};
        vec3 p = position * span;
        ${
          snowing
            ? `
          p.y -= time * .85 * speed;
          p.x += .24 * windTravel + .84*sin(.64*time + 6.28*position.z);
          p.z += cos(.77*time + 6.28*position.x);
        `
            : `
          p.y -= time * 14.56 * speed;
          p.x += windTravel * 4. * speed;
          p.xz -= 2.33*time*speed*vec2(cos(6.283*position.z),sin(6.283*position.z));
        `
        }
        vec3 offset = mod(p-cameraPosition+span*.5,span)-span*.5;
        vec3 transformed = cameraPosition + offset;
        float depth = length(offset);
        visibilityFactor = smoothstep(.65,3.9,depth) *
          (1.-smoothstep(17.,23.85,depth)) * smoothstep(-3.,-.5,transformed.y);
        ${
          snowing
            ? ""
            : `
          if(span<10.) visibilityFactor=.75*smoothstep(.47,1.5,depth)*(1.-smoothstep(3.1,4.4,depth))*smoothstep(-.3,.2,transformed.y);
          // Keep a legible streak when looking along the prevailing wind.
          float tail = float(gl_VertexID % 2) * (.23 + .26 * position.x) * min(1.,depth*.10);
          vec3 fall = vec3(-.275*drift.y,1.,0.);
          fall.xz += .16 * vec2(cos(6.283*position.z),sin(6.283*position.z));
          float projected = length(cross(fall,offset/max(.01,depth)));
          transformed += fall * tail * clamp(.75/max(projected,.1),1.,2.4);
          visibilityFactor *= 1.+.6*(1.-smoothstep(.05,.52,projected));
          visibilityFactor *= gl_VertexID % 2 == 0 ? .83 : .16;
        `
        }
      `,
        );
      shader.fragmentShader =
        "varying float visibilityFactor;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n diffuseColor.a *= visibilityFactor;",
        );
    };
  }
  const ripples = new T.InstancedMesh(
    new T.RingGeometry(0.76, 1, 12).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xcdeaff,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
    480,
  );
  for (let o of [rain, flurry, ripples]) {
    o.frustumCulled = false;
    scene.add(o);
  }
  const cloud = texture(128, (c, n) => {
    const pixels = c.createImageData(n, n);
    const values = Float32Array.from({ length: 4096 }, () => rnd());
    function noise(x, y) {
      const i = Math.floor(x),
        j = Math.floor(y),
        a = x - i,
        b = y - j,
        k = i + j * 64;
      return (
        (1 - b) * ((1 - a) * values[k] + a * values[k + 1]) +
        b * ((1 - a) * values[k + 64] + a * values[k + 65])
      );
    }
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const r = Math.hypot(x - 64, y - 64) / 64;
        pixels.data.set(
          [
            255,
            255,
            255,
            Math.max(0, 1 - r * r) ** 2 *
              (noise(x / 21, y / 21) * 160 +
                noise(x / 8, y / 8) * 80 +
                noise(x / 3, y / 3) * 35),
          ],
          (x + y * n) * 4,
        );
      }
    c.putImageData(pixels, 0, 0);
  });
  for (const { o } of plumes) o.material.map = cloud;
  const wisps = Array.from({ length: 46 }, (_, i) => {
    const o = new T.Sprite(
      new T.SpriteMaterial({
        map: cloud,
        transparent: true,
        depthWrite: false,
      }),
    );
    scene.add(o);
    return { o, i, x: rnd(), z: rnd(), h: rnd() };
  });
  const boltMat = new T.LineBasicMaterial({
    color: 0xe4f7ff,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const bolt = new T.LineSegments(new T.BufferGeometry(), boltMat);
  bolt.frustumCulled = false;
  scene.add(bolt);
  const matrix = new T.Matrix4();
  let kind,
    level,
    next = 0,
    struck = -100,
    wind = 1;
  const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = motionQuery.matches;
  motionQuery.addEventListener?.("change", (e) => {
    reducedMotion = e.matches;
  });
  let softLightning = localStorage.getItem("softLightning") === "true";
  window.addEventListener("soft-lightning-change", (e) => {
    softLightning = !!e.detail;
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "softLightning") softLightning = e.newValue === "true";
  });
  // Interpolate the whole atmosphere from its *current* state. Interrupting
  // a transition never jumps back to the previous preset.
  let current, from, target, started;
  const shade = cloudShadows(floor.material, rnd);
  const horizon = weatherFront(
    scene,
    camera,
    shade.map,
    X,
    Z,
    theme,
    cloud,
    rnd,
  );
  function set(w) {
    if (kind === w.kind && level === w.level) return;
    kind = w.kind;
    level = w.level;
    const storm = kind === "storm",
      wet = storm || kind === "rain",
      haze = kind === "fog",
      smoke = kind === "smoke";
    const hue = kind === "clear" ? sky : fog[skies.indexOf(kind)];
    const amount = [0, 0.2, 0.54, 1][level];
    target = {
      sky: new T.Color(hue),
      sun: new T.Color(wet ? 0xb4c8e3 : baseSun),
      mist: new T.Color(smoke ? 0x332d29 : hue),
      light: storm ? 0.63 : wet ? 1.24 : haze ? 1.92 : 3.15,
      rim: storm ? 0.74 : wet ? 1.1 : 1.6,
      rough: wet ? 0.52 - level * 0.079 : 0.91,
      wind: storm ? 1.8 : wet ? 1.17 : 0.78,
      rain: wet ? amount : 0,
      snow: kind === "snow" ? amount : 0,
      opacity: wet ? 0.27 + 0.083 * level : 0,
      ripples: wet ? level * 110 : 0,
      density:
        kind === "clear"
          ? 0.009
          : haze
            ? 0.011 + 0.006 * level
            : smoke
              ? 0.009 + 0.004 * level
              : 0.011 + 0.003 * level,
      haze: haze || smoke ? level * 15 : 0,
      smoke: smoke ? 1 : 0,
      shade: storm ? 0.38 : wet ? 0.32 : kind === "clear" ? 0.13 : 0.24,
    };
    started = performance.now() / 1000;
    from = current ? structuredProfile(current) : target;
    if (!current) {
      current = structuredProfile(target);
      started -= 8;
    }
    next = performance.now() / 1000 + (storm ? 4.2 : 2.7);
  }
  function structuredProfile(profile) {
    return Object.fromEntries(
      Object.entries(profile).map(([k, v]) => [k, v.isColor ? v.clone() : v]),
    );
  }
  function blend(t) {
    const f = T.MathUtils.smoothstep(t - started, 0, 8);
    for (const k in target) {
      if (target[k].isColor) current[k].lerpColors(from[k], target[k], f);
      else current[k] = T.MathUtils.lerp(from[k], target[k], f);
    }
    base.copy(current.sky);
    sun.color.copy(current.sun);
    sun.intensity = current.light;
    rim.intensity = current.rim;
    floor.material.roughness = current.rough;
    wind = current.wind;
    shade.time.value = t;
    shade.amount.value = current.shade;
    rain.visible = ripples.visible = current.rain > 0.0001;
    rain.material.opacity = current.opacity;
    flurry.visible = current.snow > 0.0001;
    flurry.material.opacity = 0.91 * Math.min(1, current.snow * 5);
  }
  function lightning(t) {
    const points = [];
    const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const distance = Math.min(
      (X + 2) / Math.max(0.001, Math.abs(right.x)),
      (Z + 2) / Math.max(0.001, Math.abs(right.z)),
    );
    const side = rnd() > 0.5 ? 1 : -1;
    const x = right.x * side * distance,
      z = right.z * side * distance;
    function branch(x, y, z, n, length, width) {
      for (let i = 0; i < n; i++) {
        const p = new T.Vector3(x, y, z);
        x += (rnd() - 0.5) * width;
        z += (rnd() - 0.5) * width;
        y -= length;
        points.push(p, new T.Vector3(x, y, z));
        if (n > 10 && i % 6 === 3) branch(x, y, z, 7, 0.53, 2.7);
      }
    }
    branch(x, 26, z, 32, 0.84, 1.02);
    bolt.geometry.dispose();
    bolt.geometry = new T.BufferGeometry().setFromPoints(points);
    struck = t;
    next = t + 9 + (3 - level) * 4 + rnd() * 9;
    window.dispatchEvent(new CustomEvent("thunder"));
  }
  function update(t) {
    blend(t);
    const density = current.density;
    scene.fog.density =
      (density / scaleFactor) *
      Math.min(1, (39 * scaleFactor) / Math.max(1, camera.position.y));
    if (kind === "storm" && t >= next) lightning(t);
    const elapsed = t - struck;
    const reduce = softLightning || reducedMotion;
    const intensity = reduce ? 0 : Math.exp(-elapsed * 4.8);
    bolt.visible = !reduce && elapsed < 0.58;
    boltMat.opacity = Math.exp(-elapsed * 5);
    flash.intensity = intensity * 4.2;
    scene.background.copy(base).lerp(flashColor, intensity * 0.56);
    scene.fog.color.copy(scene.background);
    // Integrate wind independently so a change in storm strength cannot
    // jump particles sideways after a long match.
    const dt = Math.max(0, t - drift.value.x);
    drift.value.set(t, wind);
    windTravel.value += dt * wind;
    horizon(t, windTravel.value, current, reduce);
    if (flurry.visible)
      flakes.setDrawRange(0, Math.floor(count * current.snow * 0.56));
    if (rain.visible) {
      drops.setDrawRange(0, 2 * Math.floor(count * current.rain));
      ripples.count = Math.floor(current.ripples);
      for (let i = 0; i < ripples.count; i++) {
        const [a, b, c] = seeds[i],
          life = (a + t * 2.3) % 1,
          r = 0.02 + life * 0.079;
        matrix
          .makeScale(r, 1, r)
          .setPosition((b - 0.5) * 2 * X, 0.017, (c - 0.5) * 2 * Z);
        ripples.setMatrixAt(i, matrix);
      }
      ripples.instanceMatrix.needsUpdate = true;
    }
    for (const { o, x, z, h, i } of wisps) {
      const strength = T.MathUtils.clamp(current.haze - i, 0, 1);
      o.visible = strength > 0;
      if (!o.visible) continue;
      o.material.color.copy(current.mist);
      const f = (x + t * (0.009 + 0.006 * h)) % 1;
      o.position.set((f - 0.5) * X * 3.4, 0.2 + h * 2.6, (z - 0.5) * Z * 2.6);
      o.scale.set(10 + 8 * h, 2 + h * 2 + current.smoke * (3 + h * 2), 1);
      o.material.opacity =
        strength * (0.29 + 0.17 * current.smoke) * Math.sin(f * Math.PI);
    }
    for (let { o, x, z, h, i } of plumes) {
      const vent = h < 4;
      const a = (t * (vent ? 0.29 : 0.154) + i * 0.117) % 1;
      o.position.set(
        x + a * a * wind * (vent ? 2.7 : 5),
        h + a * (vent ? 4.7 : 7),
        z + Math.sin(t + i) * 0.26,
      );
      o.scale.setScalar((vent ? 1.16 : 2.23) + a * 3.9);
      o.material.rotation = i + t * 0.17;
      o.material.opacity =
        Math.sin(a * Math.PI) * (0.57 + 0.32 * current.smoke);
    }
  }
  return {
    set,
    update,
    get wind() {
      return wind;
    },
  };
}

// Periodic noise sampled in world coordinates has no rectangular decal edges.
function cloudShadows(material, rnd) {
  const data = new Uint8Array(128 * 128);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(rnd() * 256);
  const map = new T.DataTexture(data, 128, 128, T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const time = { value: 0 },
    amount = { value: 0 };
  const terrain = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader) => {
    terrain(shader);
    Object.assign(shader.uniforms, {
      cloudTime: time,
      cloudAmount: amount,
      cloudField: { value: map },
    });
    shader.vertexShader =
      "varying vec2 cloudUV;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 cloudUV=vec2(position.x,-position.y);`,
      );
    shader.fragmentShader =
      "varying vec2 cloudUV;uniform sampler2D cloudField;uniform float cloudTime,cloudAmount;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 vec2 uvCloud=(cloudUV-vec2(.62,.17)*cloudTime)/1536.;
 float shadowField=.58*texture2D(cloudField,uvCloud).r+.28*texture2D(cloudField,uvCloud*2.35+.34).r+.14*texture2D(cloudField,uvCloud*5.7+.61).r;
 diffuseColor.rgb*=1.-cloudAmount*smoothstep(.21,.78,shadowField);`,
      );
  };
  return { time, amount, map };
}

// A camera-relative cloud deck and two layers of low-lying mist share a noise
// field. Wind is integrated by the weather mixer, including preset changes.
function weatherFront(scene, camera, noise, X, Z, theme, cloud, rnd) {
  const uniforms = {
    fieldMap: { value: noise },
    skyHue: { value: scene.fog.color },
    weatherTime: { value: 0 },
    cover: { value: 0 },
    mist: { value: 0 },
  };
  const field = `
    uniform sampler2D fieldMap;
    uniform vec3 skyHue;
    uniform float weatherTime,cover,mist;
    float strata(vec2 p){
      vec2 drift=vec2(weatherTime*.0006,weatherTime*.00017);
      float a=texture2D(fieldMap,p-drift).r;
      float b=texture2D(fieldMap,p*2.17-drift*1.71+.13*a).r;
      float c=texture2D(fieldMap,p*5.36-drift*3.72+.15).r;
      return .54*a+.28*b+.13*c+.05*texture2D(fieldMap,p*12.4-drift*9.).r;
    }`;
  const dome = new T.Mesh(
    new T.SphereGeometry(90, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 dir;
      void main(){dir=position;gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww;}`,
      fragmentShader:
        field +
        `
      varying vec3 dir;
      void main(){
        vec3 v=normalize(dir);
        vec2 p=v.xz*.052/max(.115,v.y+.16);
        float f=strata(p);
        float silver=clamp((f-strata(p+vec2(.0016,.001)))*3.,-.22,.31);
        float cloud=smoothstep(.46-cover*.32,.75-cover*.32,f);
        vec3 clearSky=skyHue*vec3(.42,.59,.87);
        vec3 sun=normalize(vec3(-.69,.36,-.65));
        float glow=pow(max(0.,dot(v,sun)),32.);
        vec3 light=vec3(1.,.75,.47)*glow*(1.-cover);
        vec3 grey=skyHue*(1.8-2.1*cover+silver)+vec3(.25-.52*cover);
        vec3 col=mix(clearSky+light,max(vec3(.012),grey)+.25*light,cloud);
        gl_FragColor=vec4(mix(skyHue,col,smoothstep(-.04,.21,v.y)),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  dome.renderOrder = -100;
  dome.frustumCulled = false;
  scene.add(dome);
  const layers = [0.31, 1.04].map((y) => {
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms,
      vertexShader: `varying vec3 w;
      void main(){vec4 wp=modelMatrix*vec4(position,1.);w=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}`,
      fragmentShader:
        field +
        `
      varying vec3 w;
      void main(){
        vec2 coord=w.xz*.0012+w.y*.37;
        float a=smoothstep(.27,.78,strata(coord));
        float dist=length(w-cameraPosition);
        float alpha=mist*a*smoothstep(2.,13.,dist)*(1.-smoothstep(85.,137.,dist));
        gl_FragColor=vec4(skyHue*1.13,alpha);
        #include <colorspace_fragment>
      }`,
    });
    const plane = new T.Mesh(new T.PlaneGeometry(360, 360), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = y;
    scene.add(plane);
    return plane;
  });
  const flare = new T.Sprite(
    new T.SpriteMaterial({
      map: cloud,
      color: 0xff7829,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  const burst = new T.PointLight(0xff812d, 0, 22);
  scene.add(flare, burst);
  let next = 4 + rnd() * 4,
    last = -30;
  const right = new T.Vector3();
  return (t, drift, w, reduce) => {
    dome.position.copy(camera.position);
    uniforms.weatherTime.value = drift;
    uniforms.cover.value = w.shade;
    uniforms.mist.value = Math.min(
      0.32,
      w.haze * 0.006 + 0.072 * w.rain + 0.04 * w.snow,
    );
    for (const layer of layers) layer.visible = uniforms.mist.value > 0.005;
    if (t > next) {
      const side = rnd() > 0.5 ? 1 : -1;
      const urban = theme === 6;
      const x = (rnd() - 0.5) * 2 * X,
        z = side * (Z + (urban ? 8 : 15) + rnd() * 5);
      flare.position.set(x, urban ? 6 + rnd() * 6 : 3 + rnd() * 4, z);
      burst.position.copy(flare.position);
      last = t;
      next = t + (urban ? 5 : 12) + rnd() * 10;
      if (typeof window !== "undefined") {
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        const pan = T.MathUtils.clamp(
          (x * right.x + z * right.z) / (X + 8),
          -0.94,
          0.94,
        );
        window.dispatchEvent(new CustomEvent("distant-blast", { detail: pan }));
      }
    }
    const age = t - last;
    const intensity = reduce
      ? 0
      : Math.exp(-age * 3.6) * T.MathUtils.smoothstep(age, 0, 0.09);
    burst.intensity = 340 * intensity;
    flare.visible = intensity > 0.004;
    flare.material.opacity = intensity * 1.35;
    flare.scale.setScalar(5 + age * 10);
  };
}
