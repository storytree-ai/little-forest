import { test } from "node:test";
import assert from "node:assert/strict";

import { type BufferAttribute, Matrix4, type MeshBasicMaterial, Vector3 } from "three";

import { SHOWER_REACH } from "@little-forest/meadow/meadow";

import { buildMeadowStage } from "./meadow-stage.ts";
import { buildWeather, GATHER_SECONDS, SUN_OUT_SECONDS } from "./weather.ts";

type Weather = ReturnType<typeof buildWeather>;
type Shower = { x: number; z: number };

// Runs the weather's drawing from `from` to `to` seconds, a frame at a time, raining round `shower` or clear.
function play(weather: Weather, shower: Shower | undefined, from: number, to: number): void {
  for (let t = from; t <= to + 1e-9; t += 1 / 30) weather.update(t, shower);
}

// Where each drop now falls, over the ground.
function drops(weather: Weather): Vector3[] {
  weather.group.updateMatrixWorld(true);
  const matrix = new Matrix4();
  return Array.from({ length: weather.drops.count }, (_, k) => {
    weather.drops.getMatrixAt(k, matrix);
    return new Vector3().setFromMatrixPosition(matrix).applyMatrix4(weather.drops.matrixWorld);
  });
}

// ADR-0040 D2: it rains near her, on a bit of the map, and is seen to rain only there.
test("ADR-0040 D2 rain falls on the ground near where she danced and only there, clouds over it, then clears", () => {
  const weather = buildWeather();
  weather.update(0, undefined);
  assert.equal(weather.clouds.visible, false, "a clear sky to begin with");
  assert.equal(weather.busy(), false);
  const shower = { x: -4, z: 3 };
  play(weather, shower, 0, 1);
  assert.ok(weather.clouds.visible && weather.drops.visible && weather.grey.visible, "clouds, raining");
  assert.ok(weather.busy());
  const falling = drops(weather);
  const away = falling.map((at) => Math.hypot(at.x - shower.x, at.z - shower.z));
  assert.ok(Math.max(...away) <= SHOWER_REACH, `no drop falls further off than the ground it wets (${Math.max(...away).toFixed(2)})`);
  assert.ok(Math.max(...away) > SHOWER_REACH * 0.85, "but out to its edge");
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const quarter = falling.filter((at) => (at.x - shower.x) * sx > 0 && (at.z - shower.z) * sz > 0).length;
    assert.ok(quarter > falling.length * 0.15, `all round her (${quarter} of ${falling.length})`);
  }
  const stage = buildMeadowStage();
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const middle = new Vector3(shower.x, 0, shower.z).project(stage.camera);
  for (const cloud of weather.clouds.children) {
    const at = cloud.getWorldPosition(new Vector3());
    assert.ok(at.y > 1, "up in the sky");
    const seen = at.clone().project(stage.camera);
    assert.ok(seen.y > middle.y + 0.1, "over it on the screen, never in front of her");
    assert.ok(Math.abs(seen.x - middle.x) < 0.5, "and no wider than the rain");
  }
  // The grey light under it fades out to nothing at its edge.
  const colour = weather.grey.geometry.getAttribute("color") as BufferAttribute;
  const position = weather.grey.geometry.getAttribute("position");
  let edge = 0;
  for (let k = 0; k < position.count; k += 1) {
    const from = Math.hypot(position.getX(k), position.getZ(k));
    assert.ok(from <= SHOWER_REACH + 1e-6);
    if (from > SHOWER_REACH - 1e-6) [edge] = [edge + 1, assert.ok(colour.getW(k) < 1e-6)];
  }
  assert.ok(edge > 12);
  assert.equal(weather.sun.visible, false);
  play(weather, undefined, 1, 1 + GATHER_SECONDS + 0.2);
  assert.equal(weather.clouds.visible, false, "then it clears");
});

test("ADR-0040 D2 dancing for rain somewhere else, the shower drifts there rather than jumping, and is soon over her", () => {
  const weather = buildWeather();
  play(weather, { x: -5, z: 0 }, 0, 1);
  const middle = () => drops(weather).reduce((sum, at) => sum + at.x, 0) / weather.drops.count;
  const before = middle();
  weather.update(1 + 1 / 30, { x: 6, z: 0 });
  assert.ok(Math.abs(middle() - before) < 1, "no jump");
  play(weather, { x: 6, z: 0 }, 1 + 2 / 30, 3);
  assert.ok(Math.abs(middle() - (before + 11)) < 0.5, `over her new place (${middle().toFixed(2)})`);
  // Once it has cleared, the next shower starts where she danced for it.
  play(weather, undefined, 3, 5);
  weather.update(5 + 1 / 30, { x: -8, z: -2 });
  assert.ok(drops(weather).every((at) => Math.hypot(at.x + 8, at.z + 2) <= SHOWER_REACH));
});

// The sun is the default weather, not a power (ADR-0041 D4): it is seen to come back out as the rain stops, over the
// ground it rained on (it never left the rest), and then keeps out of the way of the forest.
test("when the rain stops the sun comes out over where it rained for a while, then the sky is quiet; rain hides it", () => {
  const weather = buildWeather();
  const shower = { x: 2, z: 5 };
  play(weather, undefined, 0, 1);
  assert.equal(weather.sun.visible, false, "a forest that has had no rain has a quiet sky");
  play(weather, shower, 1, 3);
  assert.equal(weather.sun.visible, false, "no sun in the rain");
  play(weather, undefined, 3, 5);
  assert.ok(weather.sun.visible && weather.glow.visible, "the rain over, out it comes");
  assert.ok(weather.busy());
  assert.equal(weather.clouds.visible, false);
  const glow = weather.glow.getWorldPosition(new Vector3());
  assert.ok(Math.hypot(glow.x - shower.x, glow.z - shower.z) < 1e-6, "its warmth lies where it rained");
  for (const light of [weather.glow, weather.grey]) assert.equal((light.material as MeshBasicMaterial).depthTest, false, "a light lies over hills and hollows alike, never only the low ground");
  assert.ok(weather.sun.getWorldPosition(new Vector3()).y > 2, "the sun is up in the sky");
  play(weather, shower, 5, 5 + GATHER_SECONDS + 0.2);
  assert.equal(weather.sun.visible, false, "rain hides it");
  assert.ok(weather.clouds.visible);
  play(weather, undefined, 6, 6 + SUN_OUT_SECONDS + 2 * GATHER_SECONDS + 0.5);
  assert.equal(weather.sun.visible, false, "and after a while it is out of the way again");
  assert.equal(weather.busy(), false);
});
