import assert from "node:assert/strict";
import * as T from "three";
import { atmosphere } from "../src/client/weather.js";
globalThis.localStorage = { getItem: () => null };
globalThis.matchMedia = () => ({ matches: false });
let t = 0;
Object.defineProperty(globalThis, "performance", {
  value: { now: () => t * 1000 },
});
const scene = new T.Scene(),
  sun = new T.DirectionalLight(),
  rim = new T.DirectionalLight();
scene.background = new T.Color();
scene.fog = new T.FogExp2();
const camera = new T.PerspectiveCamera(),
  floor = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial());
const weather = atmosphere({
  scene,
  camera,
  sun,
  rim,
  floor,
  X: 15,
  Z: 11,
  scaleFactor: 1,
  theme: 0,
  texture: () => new T.Texture(),
  rnd: () => 0.35,
  plumes: [],
});
const rain = scene.children.find((o) => o.isLineSegments),
  snow = scene.children.find((o) => o.isPoints);
function render(seconds) {
  t += seconds;
  weather.update(t);
  return [
    sun.intensity,
    scene.fog.density,
    weather.wind,
    floor.material.roughness,
    rain.material.opacity,
    scene.background.r,
  ];
}
weather.set({ kind: "rain", level: 3 });
const start = render(0);
weather.set({ kind: "snow", level: 3 });
assert.deepEqual(render(0), start);
const mid = render(4);
assert(rain.visible && snow.visible && mid[0] > start[0] && mid[0] < 3.15);
weather.set({ kind: "smoke", level: 2 });
assert.deepEqual(render(0), mid);
render(8);
assert(!rain.visible && !snow.visible);
assert.equal(scene.children.filter((o) => o.isSprite && o.visible).length, 30);
weather.set({ kind: "clear", level: 1 });
render(8);
assert(!scene.children.some((o) => o.isSprite && o.visible));
console.log("Rain/snow overlap, interrupted blend and smoke fade passed");
