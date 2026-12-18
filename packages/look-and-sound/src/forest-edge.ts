import { CylinderGeometry, Euler, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { forestGap } from "@little-forest/animals/gap";

import type { ArtKinds } from "./art-kinds.ts";
import { coloured } from "./shapes.ts";

// The forest edge's gap: the animals' one way in and out (ADR-0003, ADR-0014, kept by ADR-0032 D1 until Mick says
// where they come from), under its leafy arch at the end of the worn path in from the wider forest. No hedge rings the
// glade any more (ADR-0032 D1: her patch is a section of a wider forest, not a garden); the scenery's groves stand
// round it. The arch is the game's own, drawn through the art seam from the accepted forest-edge asset's gap (or a
// code-drawn stand-in while there is none), running along its z with its meadow side to +X.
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
