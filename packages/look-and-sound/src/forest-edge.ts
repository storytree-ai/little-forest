import { ConeGeometry, CylinderGeometry, Euler, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { glade } from "@little-forest/meadow/meadow";

import type { ArtKinds } from "./art-kinds.ts";
import { coloured } from "./shapes.ts";

// The forest edge: a ring of bushes round the glade with one opening, the gap, where animals come and go, and round
// trees standing beyond it on the far sides (the near sides stay low, so nothing hides the meadow). Drawn through the
// art seam from the accepted forest-edge and round-tree assets, or code-drawn stand-ins while there are none. Pieces
// as the art factory lays them out: each runs along its z with its meadow side to +X; an edge tiles every 2 cells, the
// gap takes GAP_WIDTH, a corner 1 (and fills a side's odd cell).
export const EDGE_KIND = "forest-edge";
export const TREE_KIND = "round-tree";
export const PITCH = { edge: 2, "edge-corner": 1, gap: GAP_WIDTH } as const;
export type EdgeState = keyof typeof PITCH;

export interface EdgePiece {
  readonly state: EdgeState;
  // Its middle, in world cells (the meadow's middle at 0), and its turn about the vertical.
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

export interface ForestEdge {
  readonly group: Group;
  readonly pieces: Record<EdgeState, InstancedMesh>;
  readonly trees: InstancedMesh;
}

// The ring round a meadow this many cells a side: a corner piece at each corner, and each side closed between them,
// the gap's side (the glade's low x) opening at the gap.
export function forestEdgePieces(size: number): EdgePiece[] {
  const { min, max } = glade(size);
  const half = size / 2;
  const [low, high] = [min - half, max - half];
  const length = max - min - 1;
  const pieces: EdgePiece[] = [];
  for (const x of [low, high]) for (const z of [low, high]) pieces.push({ state: "edge-corner", x, z, turn: 0 });

  const fill = (cells: number): EdgeState[] => [...Array<EdgeState>(Math.floor(cells / 2)).fill("edge"), ...(cells % 2 === 1 ? (["edge-corner"] as const) : [])];
  const side = (states: EdgeState[], x: number, z: number, dx: number, dz: number, turn: number): void => {
    let at = 0;
    for (const state of states) {
      const middle = at + PITCH[state] / 2;
      pieces.push({ state, x: x + dx * middle, z: z + dz * middle, turn });
      at += PITCH[state];
    }
  };
  const before = forestGap(size).y - GAP_WIDTH / 2 - (min + 0.5);
  side([...fill(before), "gap", ...fill(length - before - GAP_WIDTH)], low, low + 0.5, 0, 1, 0);
  side(fill(length), low + 0.5, low, 1, 0, -Math.PI / 2);
  side(fill(length), high, low + 0.5, 0, 1, Math.PI);
  side(fill(length), low + 0.5, high, 1, 0, Math.PI / 2);
  return pieces;
}

// Where the trees beyond the edge stand: on a jittered grid on the far sides, clear of the way to the gap.
export function forestTrees(size: number): { x: number; z: number; turn: number }[] {
  const { min, max } = glade(size);
  const half = size / 2;
  const [low, high] = [min - half, max - half];
  const gapZ = forestGap(size).y - half;
  const random = mulberry32(size);
  const trees: { x: number; z: number; turn: number }[] = [];
  for (let x = low - 4.6; x < high; x += 1.9) {
    for (let z = low - 4.6; z < high; z += 1.9) {
      const [tx, tz] = [x + (random() - 0.5) * 0.8, z + (random() - 0.5) * 0.8];
      const turn = random() * Math.PI * 2;
      const beyond = (tx < low - 1.4 && tz < high - 0.5) || (tz < low - 1.4 && tx < high - 0.5);
      if (beyond && !(tx < low && Math.abs(tz - gapZ) < 2.2)) trees.push({ x: tx, z: tz, turn });
    }
  }
  return trees;
}

export function buildForestEdge(kinds: ArtKinds, ramp: Texture, meadowSize: number): ForestEdge {
  const group = new Group();
  const pieces = forestEdgePieces(meadowSize);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const euler = new Euler();
  const one = new Vector3(1, 1, 1);
  const at = new Vector3();
  const placeholders: Record<EdgeState, () => BufferGeometry> = { edge: edgeGeometry, "edge-corner": cornerGeometry, gap: gapGeometry };
  const meshes = {} as Record<EdgeState, InstancedMesh>;
  for (const state of ["edge", "edge-corner", "gap"] as const) {
    const mine = pieces.filter((piece) => piece.state === state);
    const mesh = kinds.draw(EDGE_KIND, state, mine.length, placeholders[state], ramp);
    mine.forEach((piece, i) => mesh.setMatrixAt(i, matrix.compose(at.set(piece.x, 0, piece.z), turn.setFromEuler(euler.set(0, piece.turn, 0)), one)));
    mesh.frustumCulled = false;
    meshes[state] = mesh;
    group.add(mesh);
  }
  const standing = forestTrees(meadowSize);
  const trees = kinds.draw(TREE_KIND, "grown", standing.length, treeGeometry, ramp);
  standing.forEach((tree, i) => trees.setMatrixAt(i, matrix.compose(at.set(tree.x, 0, tree.z), turn.setFromEuler(euler.set(0, tree.turn, 0)), one)));
  trees.frustumCulled = false;
  group.add(trees);
  return { group, pieces: meshes, trees };
}

// Stand-ins while the forest has no accepted art: round bushes, a leafy arch over the gap, and lollipop trees.
const bush = (x: number, z: number, radius: number) => coloured(new IcosahedronGeometry(radius, 1).scale(1, 0.8, 1).translate(x, radius * 0.75, z), "#4f8f2f");

function edgeGeometry(): BufferGeometry {
  return mergeGeometries([bush(0, -0.5, 0.6), bush(0.1, 0.5, 0.55)])!;
}

function cornerGeometry(): BufferGeometry {
  return bush(0, 0, 0.55);
}

function gapGeometry(): BufferGeometry {
  const arch = new CylinderGeometry(0.12, 0.12, 2.2, 8).rotateX(Math.PI / 2).translate(0, 1.15, 0);
  return mergeGeometries([bush(0, -1.05, 0.55), bush(0, 1.05, 0.55), coloured(arch, "#6fa83a", 1)])!;
}

function treeGeometry(): BufferGeometry {
  return mergeGeometries([
    coloured(new CylinderGeometry(0.1, 0.14, 1, 7).translate(0, 0.5, 0), "#7a4e2b"),
    coloured(new IcosahedronGeometry(0.75, 1).translate(0, 1.6, 0), "#5f9e34", 0.3),
    coloured(new ConeGeometry(0.4, 0.5, 6).translate(0, 2.2, 0), "#6fa83a", 0.5),
  ])!;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
