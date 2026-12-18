import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { Color, Mesh, MeshLambertMaterial, SRGBColorSpace, Vector3 } from "three";

import { forestGap } from "@little-forest/animals/gap";
import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { buildEmblemTree, EMBLEM_AT, emblemPose, CLUMPS, CROWN_RADIUS, CROWN_HEIGHT } from "./emblem-tree.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

// The weather controls sit side by side in the top-left corner, their buttons this wide (hands' BUTTON_PX).
const TRAY_PX = 100;
const levels = [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0];
// A colour's channels as seen on screen.
const seen = (colour: Color) => colour.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
const yellowness = (health: number): number => {
  const crown = seen(emblemPose(health, 0).crown);
  return crown.r / crown.g;
};

test("4.1 the emblem tree is full and green when the forest is balanced", () => {
  const pose = emblemPose(1, 0);
  assert.equal(pose.leaves, CLUMPS, "every clump of leaves");
  assert.equal(pose.droop, 0);
  assert.equal(pose.falling, 0, "no leaf falls");
  const crown = seen(pose.crown);
  assert.ok(crown.g > 0.55 && crown.g > crown.r * 1.2 && crown.g > crown.b * 1.2, "a green crown");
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

test("4.1 the tree stands in plain sight at the edge of the meadow, clear of the gap, the animals' way through it and the weather controls", () => {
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
  assert.ok(crown.x - radius > 2 * TRAY_PX + 40 || crown.y - radius > TRAY_PX + 40, "clear of the weather controls in the top-left corner");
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
  const tree = buildEmblemTree(MEADOW_SIZE);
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

test("the emblem tree wears the pine-kit pictures' colours in the flattened pieces' own light", () => {
  // ADR-0030 D1: the kit family, softer and less saturated than the earlier bright green and orange, and the smooth
  // Lambert light the flattened kit pieces take rather than the banded toon light, so it stands in the forest. A
  // wobbling crown dries to the ground's own grazed straw: the kit has no yellow, and its sand and dirt read as stone.
  const palette = JSON.parse(readFileSync(new URL("../art/palette.json", import.meta.url), "utf8")) as { kit: string[]; meadow: string[]; colours: Record<string, string> };
  const named = (colour: { r: number; g: number; b: number }): string =>
    Object.keys(palette.colours).find((name) => {
      const c = new Color(palette.colours[name]);
      return Math.abs(c.r - colour.r) + Math.abs(c.g - colour.g) + Math.abs(c.b - colour.b) < 0.01;
    }) ?? `unnamed ${colour.r.toFixed(3)},${colour.g.toFixed(3)},${colour.b.toFixed(3)}`;
  const kit = (name: string) => palette.kit.includes(name);
  assert.ok(kit(named(emblemPose(1, 0).crown)), `a balanced crown in a kit green (${named(emblemPose(1, 0).crown)})`);
  assert.equal(named(emblemPose(0, 0).crown), "ground-straw", "a wobbling crown the ground's own straw");
  const tree = buildEmblemTree(MEADOW_SIZE);
  const meshes: Mesh[] = [];
  tree.group.traverse((part) => {
    if (part instanceof Mesh) meshes.push(part);
  });
  for (const mesh of meshes) {
    assert.ok(mesh.material instanceof MeshLambertMaterial, "lit as the flattened pieces are");
    const colour = mesh.geometry.getAttribute("color");
    if (!colour) continue;
    for (let i = 0; i < colour.count; i += 1) {
      const name = named({ r: colour.getX(i), g: colour.getY(i), b: colour.getZ(i) });
      assert.ok(kit(name), `its trunk and fallen leaves in kit colours (${name})`);
    }
  }
});
