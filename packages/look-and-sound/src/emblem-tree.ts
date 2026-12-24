import { Color, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, OctahedronGeometry, Quaternion, Vector3, Euler } from "three";

import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { moodLevel } from "./forest-mood.ts";
import { coloured } from "./shapes.ts";

// The emblem tree: one big round tree at the meadow's edge that a parent can point at. Balanced, it is full and green
// and sways gently; as the forest wobbles it thins, dries to straw, droops and drops its leaves, one by one, so "the
// tree is sad, what does the meadow need?" can be asked without a word. It reads the same smoothed health as the
// light, so it never twitches with the meadow's noise. Drawn in code, a handful of meshes, in the pine-kit pictures'
// colours (palette.json's kit list, ADR-0030 D1) and the smooth Lambert light the flattened kit pieces take, so it
// stands in the forest rather than in front of it.

// Where it stands, in meadow cells: just outside the near-left side of the forest edge, low on the left of her screen,
// beside the meadow rather than over it. On a bigger map (ADR-0040 D5) it stands in the same spot by where she starts. Once
// she has walked out of sight of it, it shows in the corner of her screen as well (emblem-badge.ts).
export const EMBLEM_AT = { x: 22.6, y: 30.4 } as const;
export const emblemAt = (size: number): { x: number; y: number } => ({ x: EMBLEM_AT.x + (size - MEADOW_SIZE) / 2, y: EMBLEM_AT.y + (size - MEADOW_SIZE) / 2 });
// The middle of its crown above the ground, and the crown's reach, in cells.
export const CROWN_HEIGHT = 1.9;
export const CROWN_RADIUS = 1.05;
// Its footprint (meadow.ts), the ground under its trunk and low crown where nothing else goes in, in cells.
export const EMBLEM_FOOTPRINT = 0.8;
// Its crown is this many clumps of leaves; a wobbling tree loses up to LOSES of them.
export const CLUMPS = 7;
const LOSES = 4;
// How far a wobbling tree's crown sags, in cells, and its trunk leans, in radians.
const SAG = 0.3;
const LEAN = 0.12;
// A balanced tree sways this far (radians), this fast.
const SWAY = 0.035;
const SWAY_SPEED = 1.3;
// Falling leaves: at most this many in the air at once, each taking FALL_SECONDS from the crown to the grass.
const LEAVES = 14;
const FALL_SECONDS = 4.5;

// kit-grass, and kit-bark for its trunk and falling leaves. A wobbling crown dries to the ground's own grazed straw
// (palette.json's meadow list): the kit has no yellow, and its sand and dirt read as a heap of stones, not a tree.
const BRIGHT = new Color("#7a9c68");
const AUTUMN = new Color("#cfc48c");
const FALLEN = "#7b4a37";
const TRUNK = "#7b4a37";

export interface EmblemPose {
  // Clumps of leaves showing, how far it droops (0 to 1), how much of its leaves are falling (0 to 1), its crown's
  // colour and its sway now (radians).
  readonly leaves: number;
  readonly droop: number;
  readonly falling: number;
  readonly crown: Color;
  readonly sway: number;
}

export function emblemPose(health: number, seconds: number): EmblemPose {
  const level = moodLevel(health);
  return {
    leaves: CLUMPS - Math.round((1 - level) * LOSES),
    droop: 1 - level,
    falling: 1 - level,
    crown: AUTUMN.clone().lerp(BRIGHT, level),
    sway: SWAY * level * (Math.sin(seconds * SWAY_SPEED) * 0.8 + Math.sin(seconds * SWAY_SPEED * 2.3 + 1) * 0.2),
  };
}

export interface EmblemTree {
  readonly group: Group;
  // The crown's clumps, the last ones first to go.
  readonly clumps: Mesh[];
  readonly leaves: InstancedMesh;
  readonly crownColour: Color;
  // Draws it for this health at this many seconds of real time.
  update(health: number, seconds: number): void;
}

// Where each clump sits in the crown, from its middle, and how big: a big middle, a cap, and a ring round them.
const CLUMP_AT: [number, number, number, number][] = [
  [0, 0, 0, 0.72],
  [0, 0.55, 0, 0.55],
  ...Array.from({ length: CLUMPS - 2 }, (_, k): [number, number, number, number] => {
    const turn = (k / (CLUMPS - 2)) * Math.PI * 2 + 0.4;
    return [Math.cos(turn) * 0.62, (k % 2) * 0.18 - 0.1, Math.sin(turn) * 0.62, 0.5];
  }),
];

export function buildEmblemTree(meadowSize: number): EmblemTree {
  const group = new Group();
  group.position.set(emblemAt(meadowSize).x - meadowSize / 2, 0, emblemAt(meadowSize).y - meadowSize / 2);
  const tree = new Group();
  group.add(tree);
  const bark = new MeshLambertMaterial({ vertexColors: true });
  const trunk = new Mesh(
    coloured(new CylinderGeometry(0.17, 0.26, CROWN_HEIGHT, 8).translate(0, CROWN_HEIGHT / 2, 0), TRUNK),
    bark,
  );
  tree.add(trunk);
  const crown = new Group();
  crown.position.y = CROWN_HEIGHT;
  tree.add(crown);
  const crownColour = BRIGHT.clone();
  const leafy = new MeshLambertMaterial({ color: crownColour });
  const clumpGeometry = new IcosahedronGeometry(1, 1);
  const clumps = CLUMP_AT.map(([x, y, z, r]) => {
    const clump = new Mesh(clumpGeometry, leafy);
    clump.position.set(x, y, z);
    clump.scale.setScalar(r);
    crown.add(clump);
    return clump;
  });

  const leaves = new InstancedMesh(
    coloured(new OctahedronGeometry(0.09, 0).scale(1.4, 0.35, 0.9), FALLEN),
    new MeshLambertMaterial({ vertexColors: true }),
    LEAVES,
  );
  leaves.count = 0;
  leaves.frustumCulled = false;
  group.add(leaves);
  const matrix = new Matrix4();
  const at = new Vector3();
  const spin = new Quaternion();
  const euler = new Euler();
  const one = new Vector3(1, 1, 1);

  function update(health: number, seconds: number): void {
    const pose = emblemPose(health, seconds);
    crownColour.copy(pose.crown);
    leafy.color.copy(pose.crown);
    clumps.forEach((clump, k) => {
      clump.visible = k < pose.leaves;
      const [x, y, z] = CLUMP_AT[k]!;
      // A drooping crown's clumps shrink and its outer ones hang lower.
      clump.position.set(x, y - 0.25 * pose.droop * Math.hypot(x, z), z);
      clump.scale.setScalar(CLUMP_AT[k]![3] * (1 - 0.2 * pose.droop));
    });
    crown.position.y = CROWN_HEIGHT - SAG * pose.droop;
    crown.scale.set(1, 1 - 0.15 * pose.droop, 1);
    tree.rotation.set(pose.sway, 0, -LEAN * pose.droop + pose.sway * 0.6);

    leaves.count = Math.round(LEAVES * pose.falling);
    for (let k = 0; k < leaves.count; k += 1) {
      const fall = (k * 0.618 + seconds / FALL_SECONDS) % 1;
      const turn = k * 2.4;
      const reach = CROWN_RADIUS * (0.45 + 0.5 * ((k * 0.37) % 1));
      const drift = Math.sin(seconds * 1.7 + k) * 0.25 * fall;
      at.set(Math.cos(turn) * reach + drift, (CROWN_HEIGHT - SAG * pose.droop) * (1 - fall) + 0.03, Math.sin(turn) * reach + drift * 0.5);
      spin.setFromEuler(euler.set(Math.sin(seconds * 3 + k) * 0.8 * (1 - fall), turn + seconds, Math.cos(seconds * 2.5 + k) * 0.6 * (1 - fall)));
      leaves.setMatrixAt(k, matrix.compose(at, spin, one));
    }
    leaves.instanceMatrix.needsUpdate = true;
  }

  update(1, 0);
  return { group, clumps, leaves, crownColour, update };
}
