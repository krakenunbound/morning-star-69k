import * as T from "three";

// A view ray through a turbulent plume. The same 3D density field is sampled
// from every camera angle, including directly above the brazier.
const vertexShader = `
varying vec3 entry;
varying vec3 eye;
void main(){
 entry=position;
 eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragmentShader = `
precision highp sampler3D;
uniform sampler3D field;
uniform float clock;
varying vec3 entry;
varying vec3 eye;
float noise3(vec3 p){return texture(field,p/32.).r;}
void main(){
 vec3 ray=normalize(entry-eye);
 vec3 halfSize=vec3(1.15,1.36,1.15);
 vec3 t1=(-halfSize-eye)/ray;
 vec3 t2=(halfSize-eye)/ray;
 vec3 nearP=min(t1,t2),farP=max(t1,t2);
 float start=max(max(nearP.x,nearP.y),max(nearP.z,0.));
 float finish=min(farP.x,min(farP.y,farP.z));
 float stepLen=(finish-start)/28.;
 float t=clock;
 float alpha=0.;
 vec3 color=vec3(0.);
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 for(int j=0;j<28;j++){
 vec3 p=eye+ray*(start+(float(j)+jitter)*stepLen);
 float y=p.y+1.36;
 float h=y/2.72;
 p.x-=.34*h*h+.11*y*sin(3.*h-2.3*t);
 p.z-=.084*y*cos(4.*h-t*2.8);
 vec3 q=p*vec3(3.3,2.,3.3)-vec3(.55*t,4.4*t,.33*t);
 float a=noise3(q),b=noise3(q*2.24-vec3(0.,t*1.7,0.));
 float c=noise3(q*4.82);
 vec2 curl=vec2(a-.5,noise3(q+7.)-.5);
 float radius=length(p.xz+curl*(.22+.56*h));
 float heat=.74-radius-.64*h+(.37+h*.51)*(1.55*a+.94*b+.41*c-1.52)-.22*h;
 heat-=.45*smoothstep(.74,1.,h);
 float density=smoothstep(-.04,.29,heat)*(1.-smoothstep(.76,1.,h));
 float hot=clamp(heat*1.57+.47*(1.-h),0.,1.);
 vec3 tint=mix(vec3(1.,.069,.002),vec3(1.,.48,.009),smoothstep(.14,.54,hot));
 tint=mix(tint,vec3(1.,.82,.17),smoothstep(.45,.87,hot));
 tint=mix(tint,vec3(1.,.985,.79),smoothstep(.76,1.,hot));
 float amount=(1.-alpha)*(1.-exp(-density*stepLen*6.4));
 color+=amount*tint;alpha+=amount;
 if(alpha>.995)break;
 }
 if(alpha<.01)discard;
 gl_FragColor=vec4(color/alpha,alpha);
}`;
export function burn(scene, rnd) {
  const field = new T.Data3DTexture(
    Uint8Array.from({ length: 32768 }, () => rnd() * 256),
    32,
    32,
    32,
  );
  field.format = T.RedFormat;
  field.wrapS = field.wrapT = field.wrapR = T.RepeatWrapping;
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  const fires = [];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d"),
    gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "#ffe398");
  gradient.addColorStop(0.35, "#ff8b273d");
  gradient.addColorStop(1, "#ff5a0000");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 128, 128);
  const texture = new T.CanvasTexture(canvas);
  function add(x, y, z) {
    const plume = new T.Mesh(
      new T.BoxGeometry(2.3, 2.72, 2.3),
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: T.FrontSide,
        transparent: true,
        depthWrite: false,
        uniforms: { field: { value: field }, clock: { value: 0 } },
      }),
    );
    plume.position.set(x, y + 1.34, z);
    const lamp = new T.PointLight(0xff701b, 22, 7, 1.75);
    lamp.position.set(x, y + 0.7, z);
    const geom = new T.BufferGeometry();
    const xyz = new T.BufferAttribute(new Float32Array(65 * 3), 3);
    geom.setAttribute("position", xyz);
    const sparks = new T.Points(
      geom,
      new T.PointsMaterial({
        color: 0xffaa33,
        size: 0.038,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    sparks.position.set(x, y, z);
    sparks.frustumCulled = false;
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map: texture,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        opacity: 0.41,
      }),
    );
    glow.position.set(x, y + 0.76, z);
    glow.scale.set(3.8, 4.1, 1);
    glow.renderOrder = 1;
    scene.add(plume, lamp, sparks, glow);
    fires.push({ plume, lamp, xyz, seed: rnd() * 73 });
  }
  return {
    add,
    update(time) {
      for (const { plume, lamp, xyz, seed } of fires) {
        const t = time + seed;
        plume.material.uniforms.clock.value = t;
        lamp.intensity =
          21 +
          Math.sin(t * 9.3) * 3 +
          Math.sin(t * 13.7) * 2 +
          Math.sin(t * 25.1) * 1.65;
        for (let j = 0; j < xyz.count; j++) {
          const a = (t * (0.48 + (j % 7) * 0.065) + j * 0.618) % 1;
          const r = 0.45 + 0.4 * a;
          xyz.setXYZ(
            j,
            Math.sin(j * 3.7 + t * 1.6) * r + a * a * 0.86,
            a * (2 + (j % 4) * 0.57),
            Math.cos(j * 4.2 + a * 5) * r,
          );
        }
        xyz.needsUpdate = true;
      }
    },
  };
}
