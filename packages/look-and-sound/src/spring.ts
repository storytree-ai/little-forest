import { type BufferGeometry, CircleGeometry, Color, DodecahedronGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { Footprint } from "@little-forest/meadow/meadow";
import { STREAM_SURFACE, type WaterBody } from "@little-forest/meadow/water";

import { GROUND_PALETTE } from "./meadow-stage.ts";

// The spring the forest's one stream rises at (ADR-0040 D6; Mick, voice.note_9e68d744cdcb: "Seems weird that the main
// source of water is rain"), on top of its hill: a small round pool in a ring of stones, open on the side the stream
// runs out of, its water always welling up, in rings that spread from its middle and drops that hop out of it. So she
// sees, with nothing to read, that the water comes out of the ground here and runs down from it, rain or no rain.

export const POOL_RADIUS = 0.62;
const RING_RADIUS = 0.78;
const STONES = 9;
// How far either side of the way the stream runs out there is no stone, as an angle.
const GAP = 0.55;
// The pool lies this far over the stream's water, over the ground there; its rings, how many show at once and how many
// spread out a second.
const POOL_LIFT = 0.05;
const RINGS = 2.5;
const RINGS_A_SECOND = 0.6;
// The drops: how many, how high they hop and how often each does, a second.
const DROPS = 6;
const HOP = 0.42;
const HOPS_A_SECOND = 0.8;

export interface Spring {
  readonly group: Group;
  readonly pool: Mesh;
  readonly stones: Mesh;
  readonly drops: InstancedMesh;
  // Sets the stones on the ground as it lies.
  stand(): void;
  // Wells up, at this many seconds of real time.
  update(seconds: number): void;
}

// The ground the spring takes up, where nothing else goes in; none without a stream.
export function springFootprint(stream: WaterBody | undefined): Footprint[] {
  return stream === undefined ? [] : [{ x: stream.points[0]!, y: stream.points[1]!, radius: RING_RADIUS + 0.2, solid: true }];
}

// The spring of this stream, in a meadow this many cells a side whose ground stands so high at each point.
export function buildSpring({ points, surfaces }: WaterBody, size: number, ground: (x: number, y: number) => number): Spring {
  const [x, y] = [points[0]!, points[1]!];
  const surface = (surfaces?.[0] ?? STREAM_SURFACE) + POOL_LIFT;
  const out = Math.atan2(points[9]! - y, points[8]! - x);

  const welling = { value: 0 };
  const water = new MeshLambertMaterial({ color: GROUND_PALETTE.water });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.welling = welling;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPool;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPool = uv * 2.0 - 1.0;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vPool;\nuniform float welling;").replace(
      "#include <map_fragment>",
      /* glsl */ `
      float away = length(vPool);
      // Rings spreading from where it wells up, pale and flat, fading toward the stones.
      float ring = fract(away * ${RINGS.toFixed(2)} - welling);
      float pale = smoothstep(0.62, 0.68, ring) * (1.0 - smoothstep(0.84, 0.9, ring)) * (1.0 - 0.6 * away);
      pale = max(pale, 1.0 - smoothstep(0.14, 0.18, away));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.95, 0.96), 0.75 * pale);
      `,
    );
  };
  water.customProgramCacheKey = () => "little-forest-spring";
  const pool = new Mesh(new CircleGeometry(POOL_RADIUS, 28).rotateX(-Math.PI / 2), water);
  pool.receiveShadow = true;
  pool.position.set(0, surface, 0);

  const stones = new Mesh(stoneRing(out), new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  stones.castShadow = stones.receiveShadow = true;

  const drops = new InstancedMesh(new IcosahedronGeometry(0.055, 0), new MeshLambertMaterial({ color: "#dff1f3" }), DROPS);
  drops.frustumCulled = false;

  const group = new Group();
  group.position.set(x - size / 2, 0, y - size / 2);
  group.add(pool, stones, drops);
  const at = new Matrix4();

  function stand(): void {
    // Level with the lowest ground under the ring, so no stone floats.
    let lowest = surface;
    for (let k = 0; k < 8; k += 1) lowest = Math.min(lowest, ground(x + Math.cos((k / 8) * 2 * Math.PI) * RING_RADIUS, y + Math.sin((k / 8) * 2 * Math.PI) * RING_RADIUS));
    stones.position.y = Math.max(lowest, surface - 0.1);
  }
  function update(seconds: number): void {
    welling.value = (seconds * RINGS_A_SECOND) % 1;
    for (let drop = 0; drop < DROPS; drop += 1) {
      const turns = seconds * HOPS_A_SECOND + drop / DROPS;
      const t = turns % 1;
      // Each hop goes out another way.
      const way = (drop + Math.floor(turns) * 2.4) * 2.4;
      at.makeTranslation(Math.cos(way) * t * 0.34, surface + 4 * HOP * t * (1 - t) - 0.03, Math.sin(way) * t * 0.34);
      drops.setMatrixAt(drop, at);
    }
    drops.instanceMatrix.needsUpdate = true;
  }
  stand();
  update(0);
  return { group, pool, stones, drops, stand, update };
}

// The stones round the pool, big and small by turns, but for the gap the stream runs out of.
function stoneRing(out: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let k = 0; k < STONES; k += 1) {
    const turn = out + GAP + ((2 * Math.PI - 2 * GAP) * k) / (STONES - 1);
    const big = 0.17 + 0.07 * Math.abs(Math.sin(k * 2.3));
    const stone = new DodecahedronGeometry(big, 0);
    stone.rotateY(k * 1.7).rotateX(k * 0.9);
    stone.scale(1.15, 0.85, 1);
    stone.translate(Math.cos(turn) * RING_RADIUS, big * 0.4, Math.sin(turn) * RING_RADIUS);
    const shade = new Color("#a7aca6").multiplyScalar(0.88 + 0.12 * Math.cos(k * 1.9));
    const count = stone.getAttribute("position").count;
    stone.setAttribute("color", new Float32BufferAttribute(Array.from({ length: count }, () => [shade.r, shade.g, shade.b]).flat(), 3));
    parts.push(stone);
  }
  return mergeGeometries(parts)!;
}
