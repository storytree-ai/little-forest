import { test } from "node:test";
import assert from "node:assert/strict";

import { Box3, Matrix4, type MeshBasicMaterial, Plane, Raycaster, Vector2, Vector3 } from "three";

import { buildMeadowStage } from "./meadow-stage.ts";
import { buildWeather, GATHER_SECONDS, SUN_OUT_SECONDS } from "./weather.ts";

const SIZE = 48;
// How far either way of the forest's middle the camera shows the ground, on her tablet and on other screens: the
// furthest any corner of the screen looks.
const SEEN = (() => {
  const stage = buildMeadowStage();
  const ray = new Raycaster();
  const hit = new Vector3();
  let furthest = 0;
  for (const [width, height] of [[1280, 800], [1024, 768], [800, 1280]] as const) {
    stage.resize(width, height);
    stage.camera.updateMatrixWorld();
    for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
      ray.setFromCamera(new Vector2(x, y), stage.camera);
      ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), hit);
      furthest = Math.max(furthest, Math.abs(hit.x), Math.abs(hit.z));
    }
  }
  return furthest;
})();

// Runs the weather's drawing from `from` to `to` seconds, a frame at a time, under this sky.
function play(weather: ReturnType<typeof buildWeather>, sky: "clear" | "rain", from: number, to: number): void {
  for (let t = from; t <= to + 1e-9; t += 1 / 30) weather.update(t, sky);
}

test("rain falls over the whole forest, clouds across its sky, while it rains, then clears", () => {
  const weather = buildWeather(SIZE);
  weather.update(0, "clear");
  assert.equal(weather.clouds.visible, false, "a clear sky to begin with");
  assert.equal(weather.busy(), false);
  play(weather, "rain", 0, 1);
  assert.ok(weather.clouds.visible && weather.drops.visible, "clouds, raining");
  assert.ok(weather.busy());
  const fall = new Box3();
  const matrix = new Matrix4();
  const at = new Vector3();
  for (let k = 0; k < weather.drops.count; k += 1) fall.expandByPoint(at.setFromMatrixPosition((weather.drops.getMatrixAt(k, matrix), matrix)));
  assert.ok(fall.min.x <= -SEEN && fall.max.x >= SEEN && fall.min.z <= -SEEN && fall.max.z >= SEEN, `the rain falls across all the forest in sight (${fall.min.x.toFixed(1)}..${fall.max.x.toFixed(1)})`);
  const sky = new Box3().setFromObject(weather.clouds);
  assert.ok(sky.min.y > 1, "the clouds are up in the sky");
  const stage = buildMeadowStage();
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const across = weather.clouds.children.map((cloud) => cloud.getWorldPosition(new Vector3()).project(stage.camera));
  assert.ok(Math.max(...across.map((p) => p.x)) - Math.min(...across.map((p) => p.x)) > 1, "and spread across the screen's sky, not over one spot");
  assert.ok(across.every((p) => p.y > 0.3), "high on the screen, hiding little of the forest");
  assert.equal(weather.sun.visible, false);
  play(weather, "clear", 1, 1 + GATHER_SECONDS + 0.2);
  assert.equal(weather.clouds.visible, false, "then it clears");
});

// The sun is the default weather, not a power (ADR-0041 D4): it is seen to come back out as the rain stops, and then
// keeps out of the way of the forest.
test("when the rain stops the sun comes out over the whole forest for a while, then the sky is quiet; rain hides it", () => {
  const weather = buildWeather(SIZE);
  play(weather, "clear", 0, 1);
  assert.equal(weather.sun.visible, false, "a forest that has had no rain has a quiet sky");
  play(weather, "rain", 1, 3);
  assert.equal(weather.sun.visible, false, "no sun in the rain");
  play(weather, "clear", 3, 5);
  assert.ok(weather.sun.visible && weather.glow.visible, "the rain over, out it comes");
  assert.ok(weather.busy());
  assert.equal(weather.clouds.visible, false);
  const glow = new Box3().setFromObject(weather.glow);
  assert.ok(glow.min.x <= -SEEN && glow.max.x >= SEEN && glow.min.z <= -SEEN && glow.max.z >= SEEN, "its warmth lies on all the forest in sight");
  for (const light of [weather.glow, weather.grey]) assert.equal((light.material as MeshBasicMaterial).depthTest, false, "a light lies over hills and hollows alike, never only the low ground");
  assert.ok(weather.sun.getWorldPosition(new Vector3()).y > 2, "the sun is up in the sky");
  play(weather, "rain", 5, 5 + GATHER_SECONDS + 0.2);
  assert.equal(weather.sun.visible, false, "rain hides it");
  assert.ok(weather.clouds.visible);
  play(weather, "clear", 6, 6 + SUN_OUT_SECONDS + 2 * GATHER_SECONDS + 0.5);
  assert.equal(weather.sun.visible, false, "and after a while it is out of the way again");
  assert.equal(weather.busy(), false);
});
