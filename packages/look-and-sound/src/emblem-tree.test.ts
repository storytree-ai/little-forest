import { test } from "node:test";
import assert from "node:assert/strict";

import { type Color, DataTexture, SRGBColorSpace, Vector3 } from "three";

import { forestGap } from "@little-forest/animals/gap";
import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { buildEmblemTree, EMBLEM_AT, emblemPose, CLUMPS, CROWN_RADIUS, CROWN_HEIGHT } from "./emblem-tree.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

// The tray runs down the right edge, its buttons this wide (hands' BUTTON_PX).
const TRAY_PX = 100;
const levels = [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0];
// A colour's channels as seen on screen.
const seen = (colour: Color) => colour.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
const yellowness = (health: number): number => {
  const crown = seen(emblemPose(health, 0).crown);
  return crown.r / crown.g;
};

test("4.1 the emblem tree is full and bright when the forest is balanced", () => {
  const pose = emblemPose(1, 0);
  assert.equal(pose.leaves, CLUMPS, "every clump of leaves");
  assert.equal(pose.droop, 0);
  assert.equal(pose.falling, 0, "no leaf falls");
  const crown = seen(pose.crown);
  assert.ok(crown.g > 0.6 && crown.g > crown.r * 1.4, "a bright green crown");
});

test("4.1 as the forest wobbles it droops, yellows and drops its leaves, each step a little more", () => {
  const poses = levels.map((health) => emblemPose(health, 0));
  for (let k = 1; k < poses.length; k += 1) {
    assert.ok(poses[k]!.leaves <= poses[k - 1]!.leaves, `fewer leaves at ${levels[k]}`);
    assert.ok(poses[k]!.droop >= poses[k - 1]!.droop, `droops further at ${levels[k]}`);
    assert.ok(poses[k]!.falling >= poses[k - 1]!.falling, `drops more at ${levels[k]}`);
    assert.ok(yellowness(levels[k]!) >= yellowness(levels[k - 1]!) - 1e-9, `yellower at ${levels[k]}`);
  }
  const wobbling = emblemPose(0.25, 0);
  assert.ok(wobbling.leaves <= CLUMPS - 3, `clearly thinner (${wobbling.leaves} of ${CLUMPS})`);
  assert.ok(wobbling.droop > 0.6 && wobbling.falling > 0.6);
  assert.ok(yellowness(0.25) > 1, "more yellow than green");
});

test("4.1 a balanced tree sways gently; a wobbling one hangs still and heavy", () => {
  const sway = (health: number): number => Math.max(...Array.from({ length: 40 }, (_, k) => Math.abs(emblemPose(health, k * 0.1).sway)));
  assert.ok(sway(1) > 0.01 && sway(1) < 0.08, `gentle (${sway(1)})`);
  assert.ok(sway(0.2) < sway(1) / 2);
});

test("4.1 the tree stands in plain sight at the edge of the meadow, clear of the gap, the animals' way through it and the tray", () => {
  const stage = buildMeadowStage();
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const half = MEADOW_SIZE / 2;
  const screen = (x: number, y: number, z: number) => {
    const p = new Vector3(x, y, z).project(stage.camera);
    return { x: ((p.x + 1) / 2) * 1280, y: ((1 - p.y) / 2) * 800 };
  };
  const crown = screen(EMBLEM_AT.x - half, CROWN_HEIGHT, EMBLEM_AT.y - half);
  const root = screen(EMBLEM_AT.x - half, 0, EMBLEM_AT.y - half);
  // A point the crown's reach along the screen's across, and a little more for a drooping crown's spread.
  const across = CROWN_RADIUS * Math.SQRT1_2;
  const radius = Math.abs(screen(EMBLEM_AT.x - half + across, CROWN_HEIGHT, EMBLEM_AT.y - half - across).x - crown.x) * 1.15;
  assert.ok(crown.x - radius > 0 && crown.y - radius > 0 && root.y < 800, `on screen (crown at ${Math.round(crown.x)}, ${Math.round(crown.y)}, ${Math.round(radius)} px across)`);
  assert.ok(crown.x + radius < 1280 - TRAY_PX - 40, "clear of the tray");
  const gap = forestGap(MEADOW_SIZE);
  for (let along = 0; along <= 1; along += 0.1) {
    const x = gap.outsideX + (gap.x + 2 - gap.outsideX) * along;
    for (const lift of [0, 0.5]) {
      const animal = screen(x - half, lift, gap.y - half);
      assert.ok(Math.hypot(animal.x - crown.x, animal.y - crown.y) > radius + 40, "clear of the way through the gap");
    }
  }
  // It hides hardly any of the glade.
  const { min, max } = { min: half - 5, max: half + 5 };
  let hidden = 0;
  for (let j = min; j < max; j += 1) for (let i = min; i < max; i += 1) {
    const cell = screen(i + 0.5 - half, 0, j + 0.5 - half);
    if (Math.hypot(cell.x - crown.x, cell.y - crown.y) < radius) hidden += 1;
  }
  assert.ok(hidden <= 2, `${hidden} glade cells behind its crown`);
});

test("4.1 the drawn tree wears its pose: as many clumps showing, the crown's colour, and falling leaves", () => {
  const ramp = new DataTexture(new Uint8Array([150, 210, 255]), 3, 1);
  const tree = buildEmblemTree(ramp, MEADOW_SIZE);
  tree.update(1, 0);
  assert.equal(tree.clumps.filter((clump) => clump.visible).length, CLUMPS);
  assert.equal(tree.leaves.count, 0);
  assert.equal(tree.crownColour.getHex(), emblemPose(1, 0).crown.getHex());
  tree.update(0.2, 3);
  const pose = emblemPose(0.2, 3);
  assert.equal(tree.clumps.filter((clump) => clump.visible).length, pose.leaves);
  assert.ok(tree.leaves.count > 0, "leaves fall");
  assert.equal(tree.crownColour.getHex(), pose.crown.getHex());
});
