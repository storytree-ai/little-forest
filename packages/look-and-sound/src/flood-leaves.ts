import { BoxGeometry, BufferGeometry, Color, Euler, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import { type Meadow, type PlantKind, SHRUB } from "@little-forest/meadow/meadow";

import { bandedMaterial } from "./meadow-stage.ts";
import { coloured } from "./shapes.ts";

// A few leaves, and a twig with a shrub's, drifting on the water where a flood cleared plants, in place of the plants themselves (ADR-0062
// D6; Mick, voice.note_984c41a0bd7f: "a few leaves at the top, and that could be the animation of something being washed away").
// They come only of the meadow's own clearing, and change nothing in it. What they are for: contract_a945751a436b (2.34).

// To tune by watching: how long one drifts, in seconds; the most on the water at once; how far one goes, in cells, as far as the water lies
// open that way; how far round the plant they come up; and how long each takes to come and to go.
export const DRIFT_SECONDS = 8;
export const LEAVES_MOST = 24;
const DRIFTS = 2.5;
const ROUND = 0.3;
const COMES = 0.8;
const GOES = 1.8;
// A leaf's length and a twig's, in cells.
const LEAF_LONG = 0.28;
const TWIG_LONG = 0.42;
const LEAF_COLOURS = ["#7f9f45", "#a9b455", "#c9a648"].map((hex) => new Color(hex));

interface Adrift {
  twig: boolean;
  x: number;
  y: number;
  // How far it drifts in all, each way.
  alongX: number;
  alongY: number;
  from: number;
  // A number 0 to 1 of its own.
  own: number;
}

export interface FloodLeaves {
  readonly group: Group;
  // The leaves and the twigs.
  readonly meshes: readonly InstancedMesh[];
  // A flood has cleared a plant at (x, y): gives whether any leaves came of it, for there may be enough on the water.
  cleared(meadow: Meadow, x: number, y: number, kind: PlantKind, seconds: number): boolean;
  // Draws them as they are at this many seconds of real time.
  drift(meadow: Meadow, seconds: number): void;
  // Takes them all away.
  none(): void;
}

export function buildFloodLeaves(size: number): FloodLeaves {
  const leaves = new InstancedMesh(leafGeometry(), bandedMaterial(), LEAVES_MOST);
  const twigs = new InstancedMesh(twigGeometry(), bandedMaterial(), LEAVES_MOST);
  const meshes = [leaves, twigs];
  const group = new Group();
  for (const mesh of meshes) {
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const adrift: Adrift[] = [];
  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler(0, 0, 0, "YXZ");
  const scale = new Vector3();

  function cleared(meadow: Meadow, x: number, y: number, kind: PlantKind, seconds: number): boolean {
    const own = share(x, y);
    const many = 2 + (own < 0.5 ? 1 : 0) + (kind === SHRUB ? 1 : 0);
    let came = false;
    for (let k = 0; k < many && adrift.length < LEAVES_MOST; k += 1) {
      const round = (k / many + own) * Math.PI * 2;
      let [fromX, fromY] = [x + ROUND * Math.cos(round), y + ROUND * Math.sin(round)];
      if (!open(meadow, fromX, fromY)) [fromX, fromY] = [x, y];
      adrift.push({ twig: kind === SHRUB && k === many - 1, x: fromX, y: fromY, ...wayOff(meadow, fromX, fromY), from: seconds, own: share(y + k, x) });
      came = true;
    }
    return came;
  }

  function drift(meadow: Meadow, seconds: number): void {
    leaves.count = twigs.count = 0;
    for (let k = adrift.length - 1; k >= 0; k -= 1) {
      const one = adrift[k]!;
      const since = seconds - one.from;
      if (since >= DRIFT_SECONDS) {
        adrift.splice(k, 1);
        continue;
      }
      // No two go quite as fast, nor turn alike.
      const along = smooth(since / DRIFT_SECONDS) * (0.75 + 0.25 * one.own);
      const [x, y] = [one.x + one.alongX * along, one.y + one.alongY * along];
      const rocks = since * 1.7 + one.own * 6;
      const shown = smooth(since / COMES) * smooth((DRIFT_SECONDS - since) / GOES);
      const mesh = one.twig ? twigs : leaves;
      turn.setFromEuler(euler.set(0.1 * Math.sin(rocks), one.own * Math.PI * 2 + (one.own - 0.5) * 0.5 * since, 0.1 * Math.sin(rocks * 1.3)));
      at.set(x - size / 2, waterAt(meadow, x, y) + 0.03, y - size / 2);
      mesh.setMatrixAt(mesh.count, matrix.compose(at, turn, scale.setScalar(Math.max(0.001, shown))));
      if (!one.twig) mesh.setColorAt(mesh.count, LEAF_COLOURS[Math.floor(one.own * LEAF_COLOURS.length)]!);
      mesh.count += 1;
    }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  return {
    group,
    meshes,
    cleared,
    drift,
    none() {
      adrift.length = 0;
      for (const mesh of meshes) [mesh.count, mesh.visible] = [0, false];
    },
  };
}

const cellOf = (meadow: Meadow, x: number, y: number): number => Math.floor(y) * meadow.size + Math.floor(x);
const open = (meadow: Meadow, x: number, y: number): boolean => meadow.open[cellOf(meadow, x, y)] === 1;

// Which way what is loose on the water at (x, y) drifts, and how far: the way it lies open the furthest, down the land where two
// are alike.
function wayOff(meadow: Meadow, x: number, y: number): { alongX: number; alongY: number } {
  let best = { alongX: 0, alongY: 0 };
  let furthest = 0;
  for (let turn = 0; turn < 16; turn += 1) {
    const [dx, dy] = [Math.cos((turn * Math.PI) / 8), Math.sin((turn * Math.PI) / 8)];
    let far = 0;
    while (far < DRIFTS && open(meadow, x + dx * (far + 0.25), y + dy * (far + 0.25))) far += 0.25;
    if (far + 0.2 * dy <= furthest) continue;
    furthest = far + 0.2 * dy;
    best = { alongX: dx * far, alongY: dy * far };
  }
  return best;
}

// The water's height at (x, y), sloping from cell to cell as it is drawn, or the ground's where it has gone.
function waterAt(meadow: Meadow, x: number, y: number): number {
  const [left, top] = [Math.floor(x - 0.5), Math.floor(y - 0.5)];
  let [height, weight] = [0, 0];
  for (const [cx, cy] of [[left, top], [left + 1, top], [left, top + 1], [left + 1, top + 1]] as const) {
    if (!open(meadow, cx, cy)) continue;
    const cell = cellOf(meadow, cx, cy);
    const near = (1 - Math.abs(x - 0.5 - cx)) * (1 - Math.abs(y - 0.5 - cy));
    height += near * (meadow.height[cell]! + meadow.depth[cell]!);
    weight += near;
  }
  const ground = meadow.heightAt(x, y);
  return weight > 0 ? Math.max(ground, height / weight) : ground;
}

// A pointed leaf lying flat, folded a little along its rib; white, for its own colour to tint.
function leafGeometry(): BufferGeometry {
  const [long, wide] = [LEAF_LONG / 2, LEAF_LONG * 0.24];
  const edge = [[-long, 0], [-long * 0.4, wide], [long * 0.25, wide * 0.9], [long, 0]] as const;
  const corners: number[] = [];
  for (const side of [1, -1]) {
    for (let k = 0; k + 1 < edge.length; k += 1) {
      const [[ax, az], [bx, bz]] = [edge[k]!, edge[k + 1]!];
      const rib = [[ax, 0, 0], [bx, 0, 0]] as const;
      const rim = [[ax, az * 0.25, az * side], [bx, bz * 0.25, bz * side]] as const;
      for (const face of [[rib[0], rim[0], rim[1]], [rib[0], rim[1], rib[1]]]) corners.push(...(side === 1 ? face : [...face].reverse()).flat(2));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(corners, 3));
  return coloured(geometry, "#ffffff");
}

function twigGeometry(): BufferGeometry {
  return coloured(new BoxGeometry(TWIG_LONG, 0.03, 0.035), "#7b5a3c");
}

// A number 0 to 1 fixed by where something is.
function share(x: number, y: number): number {
  const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return hash - Math.floor(hash);
}

function smooth(part: number): number {
  const s = Math.min(1, Math.max(0, part));
  return s * s * (3 - 2 * s);
}
