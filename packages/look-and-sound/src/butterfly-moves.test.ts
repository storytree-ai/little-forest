import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { BUTTERFLY_JOINTED, butterflyMoves } from "./butterfly-moves.ts";
import type { Does, FlierPose } from "./flier-moves.ts";

// One butterfly doing one thing for six seconds, sixty frames a second, its poses in order.
function watch(does: Does): FlierPose[] {
  const moves = butterflyMoves();
  return Array.from({ length: 360 }, (_, frame) => ({ ...moves.pose(3, does, 0, frame / 60) }));
}
const of = (poses: FlierPose[], key: keyof FlierPose): number[] => poses.map((pose) => pose[key]);
const range = (values: number[]): number => Math.max(...values) - Math.min(...values);
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
// How many times a second its wings come up.
const beats = (poses: FlierPose[]): number => {
  const wing = of(poses, "wing");
  return wing.filter((at, k) => k > 1 && wing[k - 1]! > wing[k - 2]! && wing[k - 1]! >= at).length / 6;
};

test("the parts a butterfly is moved by are its asset's", () => {
  const record = JSON.parse(readFileSync(new URL("../art/assets/butterfly/asset.json", import.meta.url), "utf8")) as { parts: string[] };
  assert.deepEqual([...BUTTERFLY_JOINTED].sort(), [...record.parts].sort());
});

test("2.3 it folds its wings up over its back and opens them out flat, slowly enough to be seen", () => {
  const poses = watch("fly");
  assert.ok(Math.max(...of(poses, "wing")) > 1.1, "all but shut over its back");
  assert.ok(Math.min(...of(poses, "wing")) < 0, "and right down again");
  assert.ok(beats(poses) > 2 && beats(poses) < 6, `${beats(poses).toFixed(1)} beats a second`);
});

test("its hind wings follow its fore wings, a moment behind", () => {
  const poses = watch("fly");
  const [wing, hind] = [of(poses, "wing"), of(poses, "hind")];
  const apart = (by: number) => mean(wing.slice(0, 300).map((at, k) => Math.abs(at - hind[k + by]!)));
  assert.ok(apart(2) < apart(0) && apart(2) < apart(6), "best matched a couple of frames later");
});

test("2.3 it drifts: it wanders off its line and back, rising and sinking, and glides between flutters", () => {
  const poses = watch("fly");
  assert.ok(range(of(poses, "aside")) > 0.1 && range(of(poses, "up")) > 0.1, "wandering");
  assert.ok(poses.every((pose) => Math.abs(pose.aside) < 0.14 && Math.abs(pose.up) < 0.2), "never far");
  const swings = Array.from({ length: 12 }, (_, k) => range(of(poses.slice(k * 30, k * 30 + 30), "wing")));
  assert.ok(Math.min(...swings) < Math.max(...swings) * 0.6, `some half seconds all but still (${swings.map((swing) => swing.toFixed(2))})`);
});

test("at a bloom it sinks toward it and slowly folds and opens its wings", () => {
  const [rest, fly] = [watch("hover"), watch("fly")];
  assert.ok(mean(of(rest, "up")) < mean(of(fly, "up")) - 0.05, "nearer its bloom");
  assert.ok(beats(rest) < beats(fly) / 2 && mean(of(rest, "wing")) > mean(of(fly, "wing")), "its wings slower, and more shut than open");
});

test("2.3 a hungry butterfly is tired: low, its nose down, its wings slow, small in their beat and sagging", () => {
  const [hungry, fly] = [watch("want"), watch("fly")];
  assert.ok(hungry.every((pose) => pose.low === 1 && pose.pitch < -0.2));
  assert.ok(beats(hungry) < beats(fly) / 1.5, `${beats(hungry)} beats against ${beats(fly)}`);
  assert.ok(range(of(hungry, "wing")) < range(of(fly, "wing")) * 0.7 && mean(of(hungry, "wing")) < mean(of(fly, "wing")) - 0.2);
});

test("it passes smoothly from one thing to the next, its wings never jumping", () => {
  const moves = butterflyMoves();
  let last = { ...moves.pose(1, "fly", 0, 0) };
  for (let frame = 1; frame < 360; frame += 1) {
    const does: Does = frame < 120 ? "fly" : frame < 240 ? "hover" : "want";
    const pose = { ...moves.pose(1, does, 0, frame / 60) };
    assert.ok(Math.abs(pose.wing - last.wing) < 0.5 && Math.abs(pose.hind - last.hind) < 0.5, `frame ${frame}: its wings`);
    assert.ok(Math.abs(pose.up - last.up) < 0.03 && Math.abs(pose.aside - last.aside) < 0.03, `frame ${frame}: where it is`);
    last = pose;
  }
});
