import { test } from "node:test";
import assert from "node:assert/strict";

import { Matrix4, Vector3 } from "three";

import { buildMeadowStage } from "./meadow-stage.ts";
import { buildWeather, GATHER_SECONDS, RAIN_REACH, SUN_OUT_SECONDS } from "./weather.ts";

type Weather = ReturnType<typeof buildWeather>;
type Point = { x: number; z: number };

// Runs the weather's drawing from `from` to `to` seconds, a frame at a time, raining or clear, looking at one place.
function play(weather: Weather, raining: boolean, from: number, to: number, looking?: Point): void {
  for (let t = from; t <= to + 1e-9; t += 1 / 30) weather.update(t, raining, looking);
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

// ADR-0043 D3: it rains over the whole map, so all over her screen, wherever she is.
test("ADR-0043 D3 rain falls all over what she sees, whatever her screen's shape and wherever she walks, clouds along its top, then clears", () => {
  for (const looking of [{ x: 0, z: 0 }, { x: -61.3, z: 34.7 }]) {
    const weather = buildWeather();
    weather.update(0, false, looking);
    assert.equal(weather.clouds.visible, false, "a clear sky to begin with");
    assert.equal(weather.busy(), false);
    play(weather, true, 0, 1, looking);
    assert.ok(weather.clouds.visible && weather.drops.visible && weather.busy(), "clouds, raining");
    assert.equal(weather.overcast, 1);
    for (const [width, height] of [[1280, 800], [800, 1280]] as const) {
      const stage = buildMeadowStage();
      stage.resize(width, height);
      stage.look(looking.x, looking.z);
      stage.camera.updateMatrixWorld();
      // Each sixth of the screen, both ways, has its share of the drops in it.
      const seen = new Int32Array(36);
      let shown = 0;
      for (const drop of drops(weather)) {
        const at = drop.project(stage.camera);
        if (Math.abs(at.x) >= 1 || Math.abs(at.y) >= 1) continue;
        seen[Math.floor((at.y + 1) * 3) * 6 + Math.floor((at.x + 1) * 3)]! += 1;
        shown += 1;
      }
      assert.ok(Math.min(...seen) > (shown / 36) * 0.4, `${width}x${height}: all over the screen (${Math.min(...seen)} in the least of its parts, ${(shown / 36).toFixed(0)} on average)`);
      if (width < height) continue;
      for (const cloud of weather.clouds.children) assert.ok(cloud.getWorldPosition(new Vector3()).project(stage.camera).y > 0.6, "the clouds along the top, never in front of her");
    }
    play(weather, false, 1, 1 + GATHER_SECONDS + 0.2, looking);
    assert.equal(weather.clouds.visible, false, "then it clears");
    assert.equal(weather.overcast, 0);
  }
});

test("ADR-0043 D3 the sky turns as she switches it, within a frame, and whole in under a second", () => {
  const weather = buildWeather();
  weather.update(0, false);
  weather.update(1 / 30, true);
  assert.ok(weather.drops.visible && weather.overcast > 0, "the very next frame");
  play(weather, true, 1 / 30, 0.9);
  assert.equal(weather.overcast, 1);
  weather.update(0.95, false);
  assert.ok(weather.overcast < 1);
  assert.ok(GATHER_SECONDS < 1);
});

test("as she walks in the rain each drop stays over the ground it falls on", () => {
  const weather = buildWeather();
  play(weather, true, 0, 1);
  const before = drops(weather);
  weather.update(1, true, { x: 0.5, z: -0.3 });
  const after = drops(weather);
  const kept = after.filter((drop, k) => Math.abs(drop.x - before[k]!.x) < 1e-3 && Math.abs(drop.z - before[k]!.z) < 1e-3).length;
  assert.ok(kept > 0.95 * after.length, `all but those come in at the edges (${kept} of ${after.length})`);
  assert.ok(after.every((drop) => Math.abs(drop.x - 0.5) <= RAIN_REACH + 1e-3 && Math.abs(drop.z + 0.3) <= RAIN_REACH + 1e-3));
});

// The sun is the weather a forest starts in: it is seen to come back out as the rain stops, and then keeps out of the way.
test("when the rain stops the sun comes out for a while, then the sky is quiet; rain hides it", () => {
  const weather = buildWeather();
  play(weather, false, 0, 1);
  assert.equal(weather.sun.visible, false, "a forest that has had no rain has a quiet sky");
  play(weather, true, 1, 3);
  assert.equal(weather.sun.visible, false, "no sun in the rain");
  play(weather, false, 3, 5);
  assert.ok(weather.sun.visible, "the rain over, out it comes");
  assert.ok(weather.busy());
  assert.equal(weather.clouds.visible, false);
  assert.ok(weather.sun.getWorldPosition(new Vector3()).y > 2, "the sun is up in the sky");
  play(weather, true, 5, 5 + GATHER_SECONDS + 0.2);
  assert.equal(weather.sun.visible, false, "rain hides it");
  assert.ok(weather.clouds.visible);
  play(weather, false, 6, 6 + SUN_OUT_SECONDS + 2 * GATHER_SECONDS + 0.5);
  assert.equal(weather.sun.visible, false, "and after a while it is out of the way again");
  assert.equal(weather.busy(), false);
});
