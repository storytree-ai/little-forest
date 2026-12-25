import { BufferAttribute, BufferGeometry, Euler, type InstancedMesh, Quaternion } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { addParts, type ArtKinds, type MovingPart, posePart } from "@little-forest/look-and-sound/art-kinds";
import { RABBIT_KIND } from "@little-forest/look-and-sound/rabbits";

// The performance harness's jointed crowd (?crowd=100:600&joints=8), never her play: the same rabbits, their triangles
// shared out afresh among a body and that many moving parts in place of their own, and every part of every rabbit turned about its joint each frame,
// each rabbit in its own time. It costs what a jointed rabbit of the same size would, whatever its shape.
export function readJoints(query: URLSearchParams): number {
  return query.has("crowd") ? Math.max(0, Math.floor(Number(query.get("joints")) || 0)) : 0;
}

export interface JointedCrowd {
  /** The game's art, its rabbits jointed. */
  readonly kinds: ArtKinds;
  /** Poses every rabbit drawn, at this many seconds: after they are placed. */
  pose(seconds: number): void;
}

export function jointedCrowd(kinds: ArtKinds, joints: number): JointedCrowd {
  const herds: InstancedMesh[] = [];
  const turn = new Quaternion();
  const euler = new Euler();
  return {
    kinds: {
      ...kinds,
      draw(kind, state, count, placeholder, ramp, light) {
        if (kind !== RABBIT_KIND) return kinds.draw(kind, state, count, placeholder, ramp, light);
        const herd = kinds.draw(kind, state, count, placeholder, ramp, light);
        // The whole rabbit, its own parts taken off it and shared out with the rest.
        const own = Object.values(herd.userData.parts as Record<string, InstancedMesh>);
        herd.remove(...own);
        const [body, ...parts] = shares(mergeGeometries([herd, ...own].map((mesh) => mesh.geometry))!, joints + 1);
        herd.geometry = body!;
        addParts(herd, Object.fromEntries(parts.map((geometry, k): [string, MovingPart] => [`part${k}`, { geometry, joint: { at: middle(geometry) } }])));
        herds.push(herd);
        return herd;
      },
    },
    pose(seconds) {
      for (const herd of herds) {
        for (let rabbit = 0; rabbit < herd.count; rabbit += 1) {
          for (let k = 0; k < joints; k += 1) {
            const swing = 0.3 * Math.sin(seconds * 5 + rabbit * 1.7 + k);
            posePart(herd, `part${k}`, rabbit, turn.setFromEuler(euler.set(0, swing / 2, swing)));
          }
        }
      }
    },
  };
}

// A geometry's triangles, unindexed, shared out evenly in their order.
function shares(whole: BufferGeometry, count: number): BufferGeometry[] {
  const flat = whole.index ? whole.toNonIndexed() : whole;
  const triangles = flat.getAttribute("position").count / 3;
  return Array.from({ length: count }, (_, k) => {
    const [from, to] = [Math.floor((triangles * k) / count) * 3, Math.floor((triangles * (k + 1)) / count) * 3];
    const share = new BufferGeometry();
    for (const [name, attribute] of Object.entries(flat.attributes)) {
      share.setAttribute(name, new BufferAttribute(attribute.array.slice(from * attribute.itemSize, to * attribute.itemSize), attribute.itemSize));
    }
    return share;
  });
}

function middle(geometry: BufferGeometry): number[] {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  return [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2];
}
