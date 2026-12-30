import { BufferGeometry, InstancedBufferAttribute, type InstancedMesh, type Material, MeshDepthMaterial, RGBADepthPacking, type WebGLProgramParametersWithUniforms } from "three";

import { FLOWER, LONG_GRASS, type PlantKind, SHRUB, TREE } from "@little-forest/meadow/meadow";

// How a plant moves as a living thing (ADR-0045 D1), whatever its shape: it is bent softly from its foot up, never tilted
// whole. Its shader is told, plant by plant, how far its tip and its middle bend across her view, and how dry or how
// soaked it is, and moves its every corner and its colour by that:
// - drying, its leaves draw in and curl down and it pales to straw, light and crisp;
// - drowning, it slumps low and splays, its leaves hanging heavy, washed a pale watery blue, and rolls slowly.
// Both keep its own lights and darks, so neither ever reads as burnt.

// How far gone a plant that has lost this much of its health looks, 0 well to 1 spent: it nods this much of the way at once, is
// most of the way by the time it has lost FAR_BY of its health, and goes the last of it to its end.
const AT_ONCE = 0.35;
const FAR = 0.85;
const FAR_BY = 0.35;
export function illness(lost: number): number {
  return AT_ONCE * Math.min(1, lost * 20) + (FAR - AT_ONCE) * Math.min(1, lost / FAR_BY) + (1 - FAR) * lost;
}

// The size of what is nearly gone, of its own: it sinks over the last of its health.
const SINKS_FROM = 0.85;
const SINKS_TO = 0.35;
export function sinking(lost: number): number {
  return 1 - (1 - SINKS_TO) * smooth((lost - SINKS_FROM) / (1 - SINKS_FROM));
}

// A plant that a flood clears is seen washed away (Mick, voice.note_c07908278bfa: "I didn't notice it wash anything away"): it
// comes loose, tips over and floats off along the water, its own colours back so that it shows on the blue, rocking as it
// goes, and sinks small at the end. In radians and cells.
export const WASHED_OFF_SECONDS = 8;
const LOOSE_IN = 1.2;
const LIES = 0.75;
const ROCKS = 0.14;
const SINKS_AFTER = 0.8;

/** How a plant washed away looks this many seconds after it came loose: how far over it lies, how far along its way it is and
 * how soaked it still looks (each 0 to 1 but the first, in radians), and its share of its own size. */
export function washedOff(since: number): { over: number; along: number; soaked: number; size: number } {
  const through = Math.min(1, Math.max(0, since / WASHED_OFF_SECONDS));
  const loose = smooth(since / LOOSE_IN);
  return { over: loose * (LIES + ROCKS * Math.sin(since * 2.4)), along: loose * through, soaked: 1 - loose, size: 1 - smooth((through - SINKS_AFTER) / (1 - SINKS_AFTER)) };
}

// A tapped plant's spring, by its kind: how far its tip goes at first (of its height), how fast it swings (radians a second) and
// how quickly that dies away. A flower nods, a shrub rustles, a tree is slow, long grass swishes.
export const SPRING_SECONDS = 1.6;
const SPRINGS: Record<PlantKind, { far: number; fast: number; fades: number }> = {
  [FLOWER]: { far: 0.5, fast: 10.5, fades: 1.3 },
  [SHRUB]: { far: 0.26, fast: 12, fades: 1.5 },
  [TREE]: { far: 0.24, fast: 8.5, fades: 1.1 },
  [LONG_GRASS]: { far: 0.5, fast: 9, fades: 1.2 },
};
// Its tip follows its middle by this long, in seconds, and its middle goes this far of it.
const TIP_BEHIND = 0.07;
const MIDDLE = 0.3;

/** How far a plant's tip and middle bend across her view, of its height, this many seconds after its tap. */
export function springAt(kind: PlantKind, since: number): { tip: number; middle: number } {
  if (!(since > 0 && since < SPRING_SECONDS)) return { tip: 0, middle: 0 };
  const { far, fast, fades } = SPRINGS[kind];
  const swing = (at: number): number => (at <= 0 ? 0 : far * smooth(at / 0.12) * Math.exp(-fades * at) * Math.sin(at * fast) * (1 - since / SPRING_SECONDS));
  return { tip: swing(since - TIP_BEHIND), middle: MIDDLE * swing(since) };
}

// One stage giving way to the next: the next opens out of the middle of the last, a little past its size and back, while
// the last draws in and is lost inside it.
export const UNFOLD_SECONDS = 1.4;
const FOLDED = { broad: 0.4, tall: 0.85 };
const DRAWN_IN = { broad: 0.3, tall: 0.6 };
const LAST_GONE = 0.6;
const PAST = 1.1;

interface Shares { broad: number; tall: number }
/** The size of a plant's new stage, and of its last while it is still there, as shares of their own, this many seconds after it changed. */
export function unfolding(since: number): Shares & { last?: Shares } {
  const through = Math.max(0, since / UNFOLD_SECONDS);
  if (through >= 1) return { broad: 1, tall: 1 };
  const [left, eased] = [through - 1, smooth(through)];
  const opened = 1 + (PAST + 1) * left ** 3 + PAST * left ** 2;
  const shares = { broad: FOLDED.broad + (1 - FOLDED.broad) * opened, tall: FOLDED.tall + (1 - FOLDED.tall) * eased };
  if (through >= LAST_GONE) return shares;
  const gone = smooth(through / LAST_GONE);
  return { ...shares, last: { broad: 1 - (1 - DRAWN_IN.broad) * gone, tall: 1 - (1 - DRAWN_IN.tall) * gone } };
}

function smooth(share: number): number {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
}

/** What a plant's shader is told of one plant. */
export interface PlantMove {
  /** How far its tip and its middle bend across her view, to her right, of its height. */
  tip: number;
  middle: number;
  /** The land's height at its foot, and how tall it stands, in cells. */
  foot: number;
  tall: number;
  /** How dry it is, and how soaked: 0 not at all, 1 wholly. */
  dry: number;
  soaked: number;
  /** How far its leaves give: 0 for one bent at its own joints. */
  gives: number;
  /** Where it is in its slow roll, its own. */
  phase: number;
}

export interface MovingPlants {
  readonly attributes: readonly InstancedBufferAttribute[];
  set(index: number, move: PlantMove): void;
}

/** Makes a drawn plant's mesh, and its moving parts with it, bend and wither instance by instance. */
export function movingPlants(mesh: InstancedMesh, parts: readonly InstancedMesh[], most: number): MovingPlants {
  const bend = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
  const ill = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
  const material = moving(mesh.material as Material);
  for (const each of [mesh, ...parts]) {
    // Its own geometry over the asset's same corners: the asset may be drawn elsewhere, which these must not reach.
    const geometry = new BufferGeometry();
    for (const [name, attribute] of Object.entries(each.geometry.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(each.geometry.index);
    geometry.setAttribute("plantBend", bend);
    geometry.setAttribute("plantIll", ill);
    each.geometry = geometry;
    each.material = material;
    each.customDepthMaterial = depth;
  }
  return {
    attributes: [bend, ill],
    set(index, { tip, middle, foot, tall, dry, soaked, gives, phase }) {
      bend.setXYZW(index, tip, middle, foot, tall);
      ill.setXYZW(index, dry, soaked, gives, phase);
    },
  };
}

// Where each corner goes, in the world, after its instance has been placed: `spot` is the corner, `root` its plant's foot.
const MOVES = /* glsl */ `
attribute vec4 plantBend;
attribute vec4 plantIll;
vec3 plantMoved(vec3 spot, vec3 root, float roll) {
  float tall = max(plantBend.w, 0.001);
  float up = clamp((spot.y - plantBend.z) / tall, 0.0, 1.4);
  vec2 off = spot.xz - root.xz;
  float dry = plantIll.x * plantIll.z;
  float soaked = plantIll.y * plantIll.z;
  if (dry + soaked > 0.0) {
    float reach = length(off) / tall;
    // No two leaves curl alike.
    float curl = sin(off.x * 11.0 + root.x * 5.0) * sin(off.y * 9.0 + root.z * 3.0);
    spot.xz += off * (soaked * (0.34 - 0.2 * up) - dry * (0.1 + 0.26 * up + 0.1 * curl));
    spot.y -= tall * (dry * (0.1 * up + 0.55 * reach * reach + 0.05 * curl * up) + soaked * (0.34 * up + 0.5 * reach * reach));
    spot.y = max(spot.y, plantBend.z + 0.03 * tall * up);
  }
  float tip = plantBend.x + roll * plantIll.y;
  float bent = tip * up * up + plantBend.y * 2.0 * up * max(0.0, 1.0 - up);
  // To her right, across her view; and a bent stem is no longer than a straight one.
  spot.xz += vec2(0.7071, -0.7071) * bent * tall;
  spot.y -= 0.5 * bent * bent * tall;
  return spot;
}
`;
const PLACED = (roll: string): string => /* glsl */ `
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
mvPosition = instanceMatrix * mvPosition;
mvPosition.xyz = plantMoved(mvPosition.xyz, instanceMatrix[3].xyz, ${roll});
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
// Its colour, turned to straw or to a pale watery blue as light or as dark as it was.
const COLOURED = /* glsl */ `
#include <color_vertex>
float plantLight = dot(vColor.rgb, vec3(0.3, 0.6, 0.1));
vColor.rgb = mix(vColor.rgb, vec3(0.68, 0.49, 0.2) * (0.42 + 1.5 * plantLight), 0.92 * plantIll.x);
vColor.rgb = mix(vColor.rgb, vec3(0.25, 0.48, 0.66) * (0.5 + 1.6 * plantLight), 0.85 * plantIll.y);
`;

function bends(shader: WebGLProgramParametersWithUniforms, roll: string): void {
  shader.vertexShader = shader.vertexShader.replace("void main() {", `${MOVES}\nvoid main() {`).replace("#include <project_vertex>", PLACED(roll));
}

// The plant's own material, kept as it is but for its moves; one for all the plants drawn in the same light.
const made = new WeakMap<Material, Material>();
function moving(drawnAs: Material): Material {
  const before = made.get(drawnAs);
  if (before !== undefined) return before;
  const material = drawnAs.clone();
  material.onBeforeCompile = (shader, renderer) => {
    drawnAs.onBeforeCompile(shader, renderer);
    bends(shader, "0.07 * sin(swayTime * 1.1 + plantIll.w)");
    shader.vertexShader = shader.vertexShader.replace("#include <color_vertex>", COLOURED);
  };
  material.customProgramCacheKey = () => `${drawnAs.customProgramCacheKey()}-plants`;
  made.set(drawnAs, material);
  return material;
}

// The shadow it casts moves as it does.
const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
depth.onBeforeCompile = (shader) => bends(shader, "0.0");
depth.customProgramCacheKey = () => "little-forest-plants-depth";
