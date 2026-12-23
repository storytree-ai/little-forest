import { test } from "node:test";
import assert from "node:assert/strict";

import { Matrix4, Vector3 } from "three";

import { createMeadow } from "@little-forest/meadow/meadow";
import { STREAM_SURFACE, streamIn } from "@little-forest/meadow/water";

import { buildMeadowStage, waterDistanceDrawn } from "./meadow-stage.ts";
import { buildSpring, springFootprint } from "./spring.ts";

// The spring the one stream rises at (ADR-0040 D6), and the stream drawn as it runs down from it and is turned.

test("ADR-0040 D6 the spring is seen at the stream's head: a pool ringed with stones on its hill, its water always welling up", () => {
  const meadow = createMeadow({ seed: 5 });
  const stream = meadow.stream!;
  const spring = buildSpring(stream, meadow.size, meadow.heightAt);
  assert.ok(Math.hypot(spring.group.position.x + 24 - stream.points[0]!, spring.group.position.z + 24 - stream.points[1]!) < 1e-6, "where the stream begins");
  assert.ok(Math.abs(spring.pool.position.y - stream.surfaces![0]!) < 0.1, "its water level with the stream's there");
  assert.ok(spring.stones.position.y > STREAM_SURFACE + 0.7, "up on the hill");
  const drops = (seconds: number): number[] => {
    spring.update(seconds);
    const at = new Matrix4();
    return Array.from({ length: spring.drops.count }, (_, k) => (spring.drops.getMatrixAt(k, at), new Vector3().setFromMatrixPosition(at).y));
  };
  const [now, soon] = [drops(10), drops(10.3)];
  assert.ok(now.some((y, k) => Math.abs(y - soon[k]!) > 0.05), "its drops hop, whatever the weather");
  assert.ok(Math.max(...now) > spring.pool.position.y + 0.1, "up out of the pool");
  assert.deepEqual(springFootprint(undefined), [], "no stream, no spring");
});

test("ADR-0040 D6 the stream's ribbon runs down the hill from its spring, over the ground all the way", () => {
  const meadow = createMeadow({ seed: 5 });
  const stage = buildMeadowStage();
  stage.showStream(meadow.stream);
  stage.shapeLand(meadow);
  const ribbon = stage.stream.geometry.getAttribute("position");
  assert.ok(ribbon.getY(0) > 0.9 && Math.abs(ribbon.getY(ribbon.count - 1) - STREAM_SURFACE) < 0.02, "from the spring's height to the valley's");
  for (let k = 1; k < ribbon.count; k += 1) assert.ok(ribbon.getY(k) <= ribbon.getY(k - 1) + 1e-6, "only ever down");
  // The ground's vertex nearest each of its points lies under it.
  const ground = stage.ground.geometry.getAttribute("position");
  for (let k = 8; k < ribbon.count; k += 8) {
    const [x, z] = [(ribbon.getX(k) + ribbon.getX(k + 1)) / 2, (ribbon.getZ(k) + ribbon.getZ(k + 1)) / 2];
    let [near, y] = [Infinity, 0];
    for (let v = 0; v < ground.count; v += 1) {
      const away = Math.hypot(ground.getX(v) - x, ground.getZ(v) - z);
      if (away < near) [near, y] = [away, ground.getY(v)];
    }
    if (near < 0.3) assert.ok(y < ribbon.getY(k) + 0.02, `the ground at ${k} lies under it (${y.toFixed(3)} to ${ribbon.getY(k).toFixed(3)})`);
  }
});

test("ADR-0041 D3 a turned stream is drawn along its new course, and its old one is dry ground again", () => {
  const meadow = createMeadow({ seed: 5, growing: false, flowering: false });
  const stage = buildMeadowStage();
  stage.showStream(meadow.stream);
  stage.shapeLand(meadow);
  const first = streamIn(meadow.size).points;
  const k = 2 * Math.floor(0.3 * first.length);
  const [dx, dy] = [first[k + 4]! - first[k]!, first[k + 5]! - first[k + 1]!];
  const length = Math.hypot(dx, dy);
  for (const away of [2, 4, 6, 8]) for (let dance = 0; dance < 3; dance += 1) meadow.lower(first[k]! - (dy * away) / length, first[k + 1]! + (dx * away) / length);
  stage.shapeLand(meadow);
  for (let tick = 0; tick < 600; tick += 1) {
    const before = meadow.stream;
    meadow.tick();
    if (meadow.stream !== before) stage.shapeLand(meadow, stage.showStream(meadow.stream));
  }
  const drawn = (x: number, y: number): number => waterDistanceDrawn((stage.paths.image.data as Uint8Array)[(Math.floor(y * 8) * stage.paths.image.width + Math.floor(x * 8)) * 4 + 3]!);
  const { points } = meadow.stream!;
  assert.ok(drawn(points.at(-2)!, points.at(-1)!) < 0.1, "drawn to its new end");
  assert.ok(drawn(first.at(-2)!, first.at(-1)!) > 1.5, "and nothing at its old one");
  const fresh = buildMeadowStage();
  fresh.showStream(meadow.stream);
  assert.deepEqual(stage.paths.image.data, fresh.paths.image.data, "a piece at a time, the ground is painted just as it would be all at once");
  fresh.shapeLand(meadow);
  for (const name of ["position", "normal"]) {
    const [a, b] = [stage.ground.geometry.getAttribute(name).array, fresh.ground.geometry.getAttribute(name).array];
    let most = 0;
    for (let k = 0; k < a.length; k += 1) most = Math.max(most, Math.abs(a[k]! - b[k]!));
    assert.ok(most < 1e-5, `and shaped so (${name} at most ${most} off)`);
  }
});
