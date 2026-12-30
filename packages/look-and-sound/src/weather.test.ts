import { test } from "node:test";
import assert from "node:assert/strict";

import { type InstancedMesh, Matrix4, type Mesh, type MeshLambertMaterial, Vector3 } from "three";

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
test("1.6 ADR-0043 D3 rain falls all over what she sees, whatever her screen's shape and wherever she walks, clouds along its top, then clears", () => {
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

test("1.6 ADR-0043 D3 the sky turns as she switches it, within a frame, and whole in under a second", () => {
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
test("1.6 when the rain stops the sun comes out for a while, then the sky is quiet; rain hides it", () => {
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

// The marks the rain leaves as it lands, and how plain each is, 0 to 1.
function rings(weather: Weather): { at: Vector3; wide: number; plain: number }[] {
  const matrix = new Matrix4();
  const plain = (weather.rings as InstancedMesh).geometry.getAttribute("fade");
  return Array.from({ length: weather.rings.count }, (_, k) => {
    weather.rings.getMatrixAt(k, matrix);
    return { at: new Vector3().setFromMatrixPosition(matrix), wide: new Vector3().setFromMatrixScale(matrix).x, plain: plain.getX(k) };
  });
}

// increment_5019b9fd9bb1: some sign of the rain landing.
test("each drop falls to the land as it lies, and a ring spreads and fades where it lands", () => {
  const land = (x: number, z: number): number => 0.8 + 0.05 * x - 0.03 * z;
  const weather = buildWeather(undefined, land);
  play(weather, true, 0, 2);
  const stage = buildMeadowStage();
  stage.camera.updateMatrixWorld();
  for (const drop of drops(weather)) assert.ok(drop.y >= land(drop.x, drop.z) - 1e-3, "none falls through the ground");
  const now = rings(weather);
  assert.ok(now.length > 100, `${now.length} rings`);
  const flat = (at: Vector3): Vector3 => at.clone().project(stage.camera);
  // A ring is drawn a little nearer the camera than the ground it lies on, so no slope hides it: the same place on her screen.
  const nearer = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2);
  for (const { at } of now) {
    const over = (at.y - land(at.x, at.z)) / (nearer.y - 0.05 * nearer.x + 0.03 * nearer.z);
    const foot = at.clone().addScaledVector(nearer, -over);
    assert.ok(over >= 0 && over < 1 && flat(foot).distanceTo(flat(at).setZ(flat(foot).z)) < 1e-3, "on the ground");
  }
  const [young, old] = [now.filter(({ wide }) => wide < 0.08), now.filter(({ wide }) => wide > 0.14)];
  const mean = (some: typeof now): number => some.reduce((sum, { plain }) => sum + plain, 0) / some.length;
  assert.ok(young.length > 0 && old.length > 0 && mean(old) < 0.6 * mean(young), "the wider the fainter");
});

test("a drop does not land in the same place twice running", () => {
  const weather = buildWeather();
  play(weather, true, 0, 1);
  const before = drops(weather);
  play(weather, true, 1, 2);
  const after = drops(weather);
  assert.ok(after.filter((drop, k) => Math.hypot(drop.x - before[k]!.x, drop.z - before[k]!.z) > 1).length > 0.9 * after.length);
});

test("the clouds and the rain gather and clear smoothly: nothing comes or goes at a jump", () => {
  const weather = buildWeather();
  weather.update(0, false);
  const looks = () => weather.clouds.children.map((cloud) => ({ at: cloud.position.clone(), plain: weather.clouds.visible ? ((cloud as Mesh).material as MeshLambertMaterial).opacity : 0 }));
  const thick = (): number => {
    const fade = weather.drops.geometry.getAttribute("fade");
    let sum = 0;
    if (weather.drops.visible) for (let k = 0; k < weather.drops.count; k += 1) sum += fade.getX(k);
    return sum / 1100;
  };
  let [was, rain] = [looks(), thick()];
  const most = { plain: 0, moved: 0, rain: 0 };
  for (let frame = 1; frame <= 90; frame += 1) {
    weather.update(frame / 30, frame <= 45);
    const [now, falls] = [looks(), thick()];
    now.forEach(({ at, plain }, k) => {
      most.plain = Math.max(most.plain, Math.abs(plain - was[k]!.plain));
      if (plain > 0 && was[k]!.plain > 0) most.moved = Math.max(most.moved, at.distanceTo(was[k]!.at));
    });
    most.rain = Math.max(most.rain, Math.abs(falls - rain));
    [was, rain] = [now, falls];
  }
  assert.ok(most.plain > 0 && most.plain < 0.15, `a cloud comes ${most.plain.toFixed(2)} plainer in a frame at most`);
  assert.ok(most.moved < 0.25, `and drifts ${most.moved.toFixed(2)} cells`);
  assert.ok(most.rain < 0.12, `the rain ${most.rain.toFixed(2)} thicker`);
});

test("1.6 the whole of every cloud keeps to the top fifth of her screen", () => {
  const weather = buildWeather();
  play(weather, true, 0, 2);
  weather.group.updateMatrixWorld(true);
  const stage = buildMeadowStage();
  stage.camera.updateMatrixWorld();
  for (const cloud of weather.clouds.children as Mesh[]) {
    const corners = cloud.geometry.getAttribute("position");
    for (let k = 0; k < corners.count; k += 1) assert.ok(new Vector3().fromBufferAttribute(corners, k).applyMatrix4(cloud.matrixWorld).project(stage.camera).y > 0.6);
  }
});

// increment_ea80e9b2aa23: sunshine that is felt at once, and does not hide the forest.
// How plain the plainest shaft of sunlight is.
const plainest = (weather: Weather): number => {
  const fade = weather.shafts.geometry.getAttribute("fade");
  let brightest = 0;
  if (weather.sun.visible && weather.shafts.visible) for (let k = 0; k < weather.shafts.count; k += 1) brightest = Math.max(brightest, fade.getX(k));
  return brightest;
};

test("1.6 the sun that comes out is small, whole, beside the switch along the top of her screen, on the side the light falls from", () => {
  for (const [width, height] of [[1280, 800], [800, 1280]] as const) {
    const weather = buildWeather();
    play(weather, true, 0, 1);
    play(weather, false, 1, 3);
    weather.group.updateMatrixWorld(true);
    const stage = buildMeadowStage();
    stage.resize(width, height);
    stage.camera.updateMatrixWorld();
    const corners: Vector3[] = [];
    for (const mesh of weather.face.children as Mesh[]) {
      const at = mesh.geometry.getAttribute("position");
      for (let k = 0; k < at.count; k += 1) corners.push(new Vector3().fromBufferAttribute(at, k).applyMatrix4(mesh.matrixWorld).project(stage.camera));
    }
    const [left, right] = [Math.min(...corners.map(({ x }) => x)), Math.max(...corners.map(({ x }) => x))];
    assert.ok(left > -1 && right < 0, `${width}x${height}: whole, on the left (${left.toFixed(2)} to ${right.toFixed(2)})`);
    if (width < height) continue;
    // Clear of the switch, about 100 px, in the corner.
    assert.ok(left > -0.8 && corners.every(({ y }) => y > 0.6 && y < 1), "in the top fifth, beside the switch");
    assert.ok(((right - left) / 2) * width < 140, "and no bigger than a cloud");
  }
});

test("as she switches to sun its light falls across the whole forest at once, wherever she is, then thins away before the sun goes in", () => {
  const looking = { x: -61.3, z: 34.7 };
  const weather = buildWeather();
  play(weather, true, 0, 2, looking);
  assert.equal(plainest(weather), 0, "none in the rain");
  assert.equal(weather.sunshine, 0);
  weather.update(2 + 1 / 30, false, looking);
  assert.ok(plainest(weather) > 0 && weather.sunshine > 0, "the very next frame");
  play(weather, false, 2 + 1 / 30, 3, looking);
  assert.ok(weather.sunshine > 0.95, "whole within the second");
  const bright = plainest(weather);
  assert.ok(bright > 0.1 && bright < 0.45, `plain, but the forest is seen through it (${bright.toFixed(2)})`);
  // The far corner of her screen is lit too.
  weather.group.updateMatrixWorld(true);
  const stage = buildMeadowStage();
  stage.look(looking.x, looking.z);
  stage.camera.updateMatrixWorld();
  const at = weather.shafts.geometry.getAttribute("position");
  const matrix = new Matrix4();
  const ends = Array.from({ length: weather.shafts.count }, (_, k) => {
    weather.shafts.getMatrixAt(k, matrix);
    let far = new Vector3(0, 1, 0);
    for (let c = 0; c < at.count; c += 1) {
      const end = new Vector3().fromBufferAttribute(at, c).applyMatrix4(matrix).applyMatrix4(weather.shafts.matrixWorld).project(stage.camera);
      if (end.y < far.y) far = end;
    }
    return far;
  });
  assert.ok(ends.every(({ y }) => y < -0.4), "every shaft comes down past her");
  assert.ok(ends.some(({ x }) => x > 0.6) && ends.some(({ x }) => x < -0.6), "from one side of the screen to the other");
  play(weather, false, 3, 2 + SUN_OUT_SECONDS - 0.5, looking);
  assert.ok(weather.sun.visible && weather.sunshine === 0 && plainest(weather) === 0, "gone while the sun is still out");
});

test("sunshine comes and goes smoothly, by day alone, and rain puts it out", () => {
  const weather = buildWeather();
  let was = 0;
  let most = 0;
  for (let frame = 1; frame <= 30 * 16; frame += 1) {
    weather.update(frame / 30, frame < 60 || (frame > 120 && frame < 160));
    most = Math.max(most, Math.abs(weather.sunshine - was));
    was = weather.sunshine;
    if (frame === 159) assert.equal(was, 0, "rain puts it out");
  }
  assert.ok(most > 0 && most < 0.15, `${most.toFixed(2)} in a frame at most`);
  const night = buildWeather();
  play(night, true, 0, 1);
  for (let t = 1; t < 3; t += 1 / 30) night.update(t, false, undefined, 1);
  assert.equal(night.sunshine, 0);
  assert.equal(night.sun.visible, false);
});
