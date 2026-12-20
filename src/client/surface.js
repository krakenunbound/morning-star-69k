import * as T from "three";

// One inch across flats. Find the nearest centre on two offset rectangular lattices.
export function hexOverlay(width, height, cuts = []) {
  const count = Math.max(1, cuts.length);
  const mat = new T.ShaderMaterial({
    uniforms: {
      cuts: {
        value: Array.from(
          { length: count },
          (_, i) => new T.Vector4(...(cuts[i] ?? [0, 0, -1, -1])),
        ),
      },
    },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `varying vec2 p;
 void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p; uniform vec4 cuts[${count}];
 void main(){
 for(int i=0;i<${count};i++)if(all(lessThan(abs(vec2(p.x,-p.y)-cuts[i].xy),cuts[i].zw+0.1)))discard;
 vec2 stride=vec2(1.,1.7320508);
 vec2 a=mod(p+stride*.5,stride)-stride*.5;
 vec2 b=mod(p,stride)-stride*.5;
 vec2 q=abs(dot(a,a)<dot(b,b)?a:b);
 float d=.5-max(q.x,dot(q,vec2(.5,.8660254)));
 float px=max(.003,length(fwidth(p))*.49);
 float core=1.-smoothstep(.008,.012+px,d);
 float halo=1.-smoothstep(.007,.018+px,d);
 gl_FragColor=vec4(mix(vec3(.015,.032,.045),vec3(.62,.91,1.),core),.46*halo);
 }`,
  });
  const grid = new T.Mesh(new T.PlaneGeometry(width, height), mat);
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = 0.009;
  grid.visible = false;
  return grid;
}

// Periodic slopes and foam. Mipmapping damps the small waves seen from orbit.
// Integer wave vectors keep every channel continuous across the texture seam.
function capillaries() {
  const n = 128;
  const buffer = new Uint8Array(4 * n * n);
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) * Math.PI * 2) / n;
    const z = (Math.floor(i / n) * Math.PI * 2) / n;
    let dx = 0,
      dz = 0,
      froth = 0;
    for (let j = 1; j <= 17; j++) {
      const kx = ((j * 13) % 15) - 7;
      const kz = 3 + ((j * j * 3 + 2 * j) % 19);
      const phase = x * kx + z * kz + 2.39 * j;
      const d = Math.cos(phase) / Math.sqrt(kx * kx + kz * kz);
      dx += d * kx;
      dz += d * kz;
      froth += Math.sin(phase);
    }
    buffer[i * 4] = T.MathUtils.clamp(128 + 31 * dx, 0, 255);
    buffer[i * 4 + 1] = T.MathUtils.clamp(128 + 22 * dz, 0, 255);
    buffer[i * 4 + 2] = T.MathUtils.clamp(128 + 20 * froth, 0, 255);
    buffer[i * 4 + 3] = 255;
  }
  const map = new T.DataTexture(buffer, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

export function harbor(X, Z) {
  // Dense wave geometry at the waterline, stretching out to the far horizon.
  const geo = new T.PlaneGeometry(2, 2, 192, 192);
  const positions = geo.attributes.position;
  function offshore(v, half) {
    return v * (half + 21) + 520 * Math.sign(v) * Math.abs(v) ** 16;
  }
  for (let i = 0; i < positions.count; i++)
    positions.setXY(
      i,
      offshore(positions.getX(i), X),
      offshore(positions.getY(i), Z),
    );
  const surface = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        haze: { value: new T.Color() },
        density: { value: 0.01 },
        stormStrength: { value: 0 },
        island: { value: 0 },
        size: { value: new T.Vector2(X, Z) },
        ripples: { value: capillaries() },
      },
      vertexShader: `
        uniform float time, stormStrength;
        varying vec3 world;
        varying vec2 slope;
        varying float crest;
        // Directional waves with deep-water dispersion and sharpened crests.
        void train(inout vec3 pos, vec2 source, vec2 d, float k, float amplitude, float phase) {
          float a = dot(source,d) * k - time * sqrt(4.1 * k) + phase;
          float s = sin(a), c = cos(a);
          pos.y += amplitude * (s + .16 * (2. * s*s - 1.));
          slope += d * (k * amplitude * c * (1. + .64 * s));
        }
        void main() {
          world = (modelMatrix * vec4(position,1.)).xyz;
          vec2 p = world.xz;
          float level = world.y;
          float height = .77 + .87 * stormStrength;
          slope = vec2(0.);
          train(world,p,vec2(.82,.572),.91,.123*height,0.);
          train(world,p,vec2(-.27,.963),1.47,.073*height,4.3);
          train(world,p,vec2(.97,-.243),2.03,.044*height,.6);
          train(world,p,vec2(.28,.96),2.97,.027*height,1.9);
          crest = (world.y-level)/height;
          gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
        }`,
      fragmentShader: `
        uniform float time, density, stormStrength, island;
        uniform vec2 size;
        uniform vec3 haze;
        uniform sampler2D ripples;
        varying vec3 world;
        varying vec2 slope;
        varying float crest;

        void main() {
          vec2 p = world.xz;
          vec3 eye = normalize(cameraPosition-world);
          float dist = length(cameraPosition-world);
          float t = time;
          vec2 outer = max(abs(p)-size,vec2(0.));
          float shore = length(outer);
          // Match the scalloped reef in islandLand, including its sloping beach.
          if (island > .5) {
            shore -= 6.7 + 1.13*sin(p.x*.42+p.y*.23)
              + .84*cos(p.y*.58-p.x*.16)+.35*sin(p.x*1.39-p.y*1.04);
            shore += (world.y+1.1)*2.36;
          }
          vec3 a = texture2D(ripples, p*.073-vec2(.015,.036)*t).xyz - .5;
          vec3 b = texture2D(ripples, mat2(.8,.6,-.6,.8)*p*.167+vec2(-.043,.021)*t+.043*a.xy).xyz - .5;
          vec3 c = texture2D(ripples, p.yx*.42-vec2(.087,.061)*t+.055*b.xy).xyz - .5;
          vec2 fine = a.xy*.53 + b.xy*.34 + c.yx*.19;
          vec3 n = normalize(vec3(0.,1.,0.) - vec3(
            slope + fine*(.9+.52*stormStrength), 0.).xzy);
          vec3 reflection = reflect(-eye,n);
          float grazing = 1.-clamp(dot(eye,n),0.,1.);
          float fresnel = .047+.9*pow(grazing,4.);
          float shallow = 1.-smoothstep(-.8, mix(3.,12.,island),shore+a.z);
          float h = clamp(.43+crest*1.6+a.z*.52+b.z*.3,0.,1.);
          vec3 deep = mix(vec3(.024,.118,.162),vec3(.019,.195,.29),island);
          vec3 reef = mix(vec3(.051,.27,.279),vec3(.063,.65,.631),island);
          vec3 body = mix(deep,reef,shallow*.84+.15*h);
          body += vec3(.031,.098,.095)*(h-.23);
          body *= 1.-stormStrength*.35;
          // Warm key light and a cool sky reflected at the grazing angle.
          vec3 sky = mix(haze * 1.29 + vec3(.21,.22,.24),haze*.8+vec3(.11,.17,.22),
            smoothstep(0.,.77,reflection.y));
          float sunlight = max(0.,dot(reflection,normalize(vec3(-14.,18.,-16.))));
          vec3 water = mix(body,sky,fresnel);
          water += vec3(1.,.826,.589) * (.26*pow(sunlight,14.)+1.41*pow(sunlight,191.))
            * (1.-.82*stormStrength);
          // Bright, broken capillary foam follows the displaced shoreline.
          float foamNoise = a.z*.85+b.z*.66+c.z*.57;
          float reach = mix(1.65,4.25,island);
          float wash = shore + .22*sin(p.x*.76+p.y*.53+t*1.3)+foamNoise*.75;
          float breaker = .5 + .5*cos(wash*4.05+t*2.09+2.*a.z);
          float lace = smoothstep(.21,.62,breaker*.48+foamNoise+.075);
          float froth = (1.-smoothstep(.0,reach,wash))*lace;
          froth += (1.-smoothstep(.0,.44,wash))*.66;
          froth += smoothstep(.198-.068*stormStrength,.31,crest+.076*foamNoise)*lace;
          water = mix(water, vec3(.77,.898,.912)+.15*c.z, clamp(froth,0.,.93));
          float fog = 1.-exp(-density*density*dist*dist);
          gl_FragColor = vec4(mix(water,haze,fog),1.);
        }`,
    }),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = -1.1;
  return surface;
}
