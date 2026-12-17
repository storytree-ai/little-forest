import { CylinderGeometry, Euler, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { glade } from "@little-forest/meadow/meadow";

import type { ArtKinds } from "./art-kinds.ts";
import { mulberry32, PIECES, type SceneryPiece } from "./scenery.ts";
import { coloured } from "./shapes.ts";

// The forest edge: a loose hedge of the bought kit's flattened bushes and ferns round the glade (edgeShrubs, drawn with
// the scenery), with one opening, the gap, where animals come and go, under its leafy arch. The arch is the game's
// own, drawn through the art seam from the accepted forest-edge asset's gap (or a code-drawn stand-in while there is
// none), running along its z with its meadow side to +X. The round hedge and the round trees beyond it, in the game's
// earlier look, are no longer drawn: the edge's shrubs and the scenery's pine groves stand in their place.
export const EDGE_KIND = "forest-edge";

export interface GapPiece {
  // Its middle, in world cells (the meadow's middle at 0), and its turn about the vertical.
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

export interface ForestEdge {
  readonly group: Group;
  readonly gap: InstancedMesh;
}

// Where the gap's arch stands: over the animals' way through the glade's low-x side.
export function gapPiece(size: number): GapPiece {
  const gap = forestGap(size);
  return { x: gap.x - size / 2, z: gap.y - size / 2, turn: 0 };
}

// The edge's shrubs, the bought kit's flattened bushes and ferns in a loose hedge just outside the glade, closing each
// side but at the gap: leafy bushes along the far sides, ferns with a bush here and there along the near sides, so they
// stay low where she looks over them into the glade. In meadow cells, as the scenery's pieces.
export function edgeShrubs(size: number): SceneryPiece[] {
  const { min, max } = glade(size);
  const gap = forestGap(size);
  const random = mulberry32(size + 7);
  const shrubs: SceneryPiece[] = [];
  const pick = (kind: "bush" | "fern") => PIECES[kind][Math.floor(random() * PIECES[kind].length)]!;
  const side = (far: boolean, along: (t: number, out: number) => [number, number], open: (t: number) => boolean) => {
    for (let t = min - 0.2; t <= max + 0.2; t += far ? 0.62 : 0.7) {
      if (open(t)) continue;
      const kind = far || random() < 0.25 ? "bush" : "fern";
      const out = (far ? min - 0.45 : max + 0.5) + (random() - 0.5) * 0.25;
      const [x, y] = along(t + (random() - 0.5) * 0.2, out);
      shrubs.push({ kind, id: pick(kind), x, y, scale: (kind === "bush" ? 0.7 : 0.85) + random() * 0.25 });
    }
  };
  side(true, (t, out) => [out, t], (t) => Math.abs(t - gap.y) < GAP_WIDTH / 2 + 0.2);
  side(true, (t, out) => [t, out], () => false);
  side(false, (t, out) => [out, t], () => false);
  side(false, (t, out) => [t, out], () => false);
  return shrubs;
}

export function buildForestEdge(kinds: ArtKinds, ramp: Texture, meadowSize: number): ForestEdge {
  const group = new Group();
  const piece = gapPiece(meadowSize);
  const gap = kinds.draw(EDGE_KIND, "gap", 1, gapGeometry, ramp);
  gap.setMatrixAt(0, new Matrix4().compose(new Vector3(piece.x, 0, piece.z), new Quaternion().setFromEuler(new Euler(0, piece.turn, 0)), new Vector3(1, 1, 1)));
  gap.frustumCulled = false;
  group.add(gap);
  return { group, gap };
}

// The stand-in while the forest has no accepted art: a leafy arch over the gap between two round bushes.
const bush = (x: number, z: number, radius: number) => coloured(new IcosahedronGeometry(radius, 1).scale(1, 0.8, 1).translate(x, radius * 0.75, z), "#4f8f2f");

function gapGeometry(): BufferGeometry {
  const arch = new CylinderGeometry(0.12, 0.12, 2.2, 8).rotateX(Math.PI / 2).translate(0, 1.15, 0);
  return mergeGeometries([bush(0, -1.05, 0.55), bush(0, 1.05, 0.55), coloured(arch, "#6fa83a", 1)])!;
}
