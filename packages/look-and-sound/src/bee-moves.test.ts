import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { BEE_JOINTED, beeMoves } from "./bee-moves.ts";
import type { Does, FlierPose } from "./flier-moves.ts";

// One bee doing one thing for two seconds, sixty frames a second, its poses in order.
function watch(does: Does, facing = 0): FlierPose[] {
  const moves = beeMoves();
  return Array.from({ length: 120 }, (_, frame) => ({ ...moves.pose(3, does, facing, frame / 60) }));
}
const range = (poses: FlierPose[], key: keyof FlierPose): number => Math.max(...poses.map((pose) => pose[key])) - Math.min(...poses.map((pose) => pose[key]));
const mean = (poses: FlierPose[], key: keyof FlierPose): number => poses.reduce((sum, pose) => sum + pose[key], 0) / poses.length;
// How many times its wings come up in the two seconds.
const beats = (poses: FlierPose[]): number => {
  const middle = mean(poses, "wing");
  return poses.filter((pose, k) => k > 0 && poses[k - 1]!.wing <= middle && pose.wing > middle).length;
};

test("the parts a bee is moved by are its asset's", () => {
  const record = JSON.parse(readFileSync(new URL("../art/assets/bee/asset.json", import.meta.url), "utf8")) as { parts: string[] };
  assert.deepEqual([...BEE_JOINTED].sort(), [...record.parts].sort());
});

test("2.3 a bee beats its wings, hovering and flying, wide and quick", () => {
  for (const does of ["hover", "fly"] as const) {
    const poses = watch(does);
    assert.ok(range(poses, "wing") > 1, `${does}: up and down through ${range(poses, "wing").toFixed(2)} radians`);
    assert.ok(beats(poses) >= 14, `${does}: ${beats(poses)} beats in two seconds`);
    assert.ok(beats(poses) <= 24, `${does}: slow enough that no frame rate she plays at turns it into a flicker (${beats(poses)})`);
  }
});

test("2.23 a bee sitting keeps its place, its wings folded and all but still", () => {
  const poses = watch("sit");
  assert.ok(range(poses, "wing") < 0.4 && beats(poses) <= 3, `${range(poses, "wing")}, ${beats(poses)}`);
  assert.ok(poses.every((pose) => pose.along === 0 && pose.aside === 0 && pose.up === 0 && pose.low === 0));
});

test("2.3 a hungry bee is tired: low, nose and tail hanging, its wings slow and sagging", () => {
  const [hungry, flying] = [watch("want"), watch("fly")];
  assert.ok(beats(hungry) < beats(flying) / 2, `${beats(hungry)} beats against ${beats(flying)}`);
  assert.ok(range(hungry, "wing") < range(flying, "wing") && mean(hungry, "wing") < mean(flying, "wing"), "smaller and lower");
  assert.ok(hungry.every((pose) => pose.low === 1 && pose.pitch < -0.25), "low, its nose down");
  assert.ok(flying.every((pose) => pose.low === 0));
  assert.ok(mean(hungry, "tail") > mean(flying, "tail") + 0.3, "its tail end hangs");
});

test("hovering, it sways round its bloom, never far; flying, it keeps to its way", () => {
  const poses = watch("hover");
  assert.ok(range(poses, "aside") > 0.03, "it sways");
  assert.ok(poses.every((pose) => Math.hypot(pose.aside, pose.along) < 0.09), "over its bloom still");
  assert.ok(watch("fly").every((pose) => pose.aside === 0 && pose.along === 0));
});

test("it passes smoothly from one thing to the next, its wings never jumping, and leans into a turn", () => {
  const moves = beeMoves();
  for (let frame = 0; frame < 60; frame += 1) moves.pose(1, "fly", 0, frame / 60);
  let last = { ...moves.pose(1, "fly", 0, 1) };
  let leaned = 0;
  for (let frame = 61; frame < 180; frame += 1) {
    const pose = { ...moves.pose(1, "want", 1.5, frame / 60) };
    assert.ok(Math.abs(pose.low - last.low) < 0.12 && Math.abs(pose.pitch - last.pitch) < 0.12 && Math.abs(pose.faces - last.faces) < 0.3, `frame ${frame}`);
    assert.ok(Math.abs(pose.wing - last.wing) < 0.75, `frame ${frame}: its wings`);
    leaned = Math.max(leaned, pose.roll);
    last = pose;
  }
  assert.ok(last.low > 0.99 && Math.abs(last.faces - 1.5) < 0.25, "and gets there");
  assert.ok(leaned > 0.2, `leaning into the turn (${leaned.toFixed(2)})`);
});

test("it turns the short way round", () => {
  const moves = beeMoves();
  moves.pose(1, "fly", 3, 0);
  const turned = Math.sin(moves.pose(1, "fly", -3, 1 / 60).faces - 3);
  assert.ok(turned > 0 && turned < Math.PI * 2 - 6, `${turned}`);
});

test("bees that have gone are forgotten", () => {
  const moves = beeMoves();
  for (const id of [1, 2, 3]) moves.pose(id, "fly", 0, 0);
  moves.keep(new Set([2]));
  assert.equal(moves.known, 1);
});
