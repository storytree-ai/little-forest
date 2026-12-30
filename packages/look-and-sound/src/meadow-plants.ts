import { type BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Quaternion, type Texture, Vector3 } from "three";

import { BLOOM, DROWNING, FLOWER, HEALTHY, LONG_GRASS, PLANT_KINDS, SHRUB, TREE, WILTING, type Area, type Footprint, type Harm, type Meadow, type PlantKind } from "@little-forest/meadow/meadow";

import { type ArtKinds, posePart } from "./art-kinds.ts";
import { islandEdge } from "./island.ts";
import { TICK_SECONDS } from "@little-forest/meadow/clock";
import { dirtAt } from "@little-forest/meadow/dirt";

import { HERON_KIND, HERON_SCALE } from "./herons.ts";
import { AZIMUTH_DEGREES, bandedMaterial, brownness, cracksOpen, grassGreen, GROUND_PALETTE, groundDrift, sandiness } from "./meadow-stage.ts";
import { illness, type MovingPlants, movingPlants, type PlantMove, sinking, SPRING_SECONDS, springAt, unfolding, UNFOLD_SECONDS, WASHED_OFF_SECONDS, washedOff } from "./plant-moves.ts";
import { ofStone } from "./scenery.ts";
import { THOUGHT_KIND, THOUGHT_SCALE } from "./thoughts.ts";
import { CLOUD_KIND, CLOUD_SCALE } from "./weather.ts";

// The meadow's plants: a tuft of short grass, the art factory's own (ADR-0045 D1), in every cell of green ground (in a flood
// it thins and sinks as its ground goes bare, ADR-0046 D5), standing taller and fuller where the grass is lusher (and sunk under a puddle),
// paling to straw as the ground's own grass does, and none through a burrow or a stone; and what grows, the flowers that open by
// themselves in lush grass (ADR-0039) and the long grass, shrubs and saplings that grow into trees which lush green grows
// by itself (ADR-0038 D3), each drawn from the art factory's own asset in its stage (each clump of long grass a
// little its own size by where it stands), growing in sight from a small first sprout to full size:
// within each stage it grows a little every tick, and each stage opens out of the last at the height that one
// reached, as that draws in, so it never jumps. All of them move as living things, bent softly from the foot up
// (plant-moves.ts): a tap sets one springing; as its health falls in drought it curls in and pales to straw, and in a puddle it
// slumps and splays, a watery blue; it gets up again as it recovers, with a glad little spring once it is well; and at the
// very end of its health it sinks small, or in open water comes loose and floats off on it. A flower stands with its open face turned toward her, and in trouble keeps its stem
// standing while its neck bows and its head sinks and hangs, whichever stage it is at (ADR-0043 D5, ADR-0045 D1). One instanced mesh per
// kind and stage, so the whole meadow is a handful of draw calls whatever grows in it. Only what grows on the meadow's
// living cells, round where she is, is drawn (ADR-0040 D5), more than fills her screen.

// A tuft's height in cells, from grazed bare to lush.
const TUFT_LOW = 0.12;
const TUFT_HIGH = 0.46;
// How broad it is drawn, of its asset's own breadth, from grazed bare to lush: lush, they fill much of the ground between them.
const TUFT_NARROW = 0.6;
const TUFT_BROAD = 1.6;
// The least of that height and breadth a tuft has as its own, so that the grass is not one stamp repeated.
export const TUFT_LEAST = 0.78;
// A tuft's height in cells, and how broad it is drawn of its asset's own breadth, on grass this lush (0 to 1), before its
// own share of both. The art factory's scene and line-up draw it by these too.
export const tuftHeight = (lush: number): number => TUFT_LOW + (TUFT_HIGH - TUFT_LOW) * lush;
export const tuftBreadth = (lush: number): number => TUFT_NARROW + (TUFT_BROAD - TUFT_NARROW) * lush;
// How light a tuft gone all to straw is, of the ground's own straw: a little darker, so that its blades still show on it.
const TUFT_STRAW = 0.8;
// How far a burrow's mound swells past its footprint, in cells.
const MOUND_SWELLS = 0.1;
// Under a puddle a tuft sinks to a hair, hidden by the water.
const SUNK = 0.001;
// Each kind's art (its asset's kind) and its three stages' states, first sprout to full size, by the meadow's stage.
export const PLANT_ART: Record<PlantKind, string> = { [FLOWER]: "flower", [SHRUB]: "shrub", [TREE]: "tree", [LONG_GRASS]: "long-grass" };
export const PLANT_STATES: Record<PlantKind, readonly [string, string, string]> = {
  [FLOWER]: ["seedling", "bud", "bloom"],
  [SHRUB]: ["sprout", "young", "grown"],
  [TREE]: ["sapling", "young", "grown"],
  [LONG_GRASS]: ["short", "tall", "long"],
};
// A flower in bloom opens in one of the flower asset's three colourways, its own for good.
export const BLOOMS = ["bloom", "bloom-pink", "bloom-violet"] as const;
// How much bigger than its asset each kind is drawn, stage by stage: her flower stands out over the grass, not lost in
// it; first sprouts show from the start; and full grown, a shrub stands a little over a flower and a
// tree, a little over half its asset's size, clearly under the standing pines (ADR-0038 D3), so a green patch full of
// them still reads tidy. Each kind's footprint (meadow.ts, PLANT_SPREAD) is its grown crown's.
const DRAWN: Record<PlantKind, readonly [number, number, number]> = { [FLOWER]: [2, 2, 2], [SHRUB]: [1.3, 1.15, 1.05], [TREE]: [1, 0.75, 0.56], [LONG_GRASS]: [1, 1, 1] };
// How much bigger than its asset a plant is drawn full grown in one of its art's states (a bloom's every colourway as its
// last), a thought bubble once it has popped up, the heron, and the rain cloud at the middle of its six sizes; 1 for anything
// else. For the art factory's line-up, which shows things as the game does.
export function drawnScale(art: string, state: string): number {
  if (art === THOUGHT_KIND) return THOUGHT_SCALE;
  if (art === HERON_KIND) return HERON_SCALE;
  if (art === CLOUD_KIND) return CLOUD_SCALE;
  const kind = PLANT_KINDS.find((each) => PLANT_ART[each] === art);
  if (kind === undefined) return 1;
  const stage = PLANT_STATES[kind].indexOf(state);
  return DRAWN[kind][stage === -1 ? BLOOM : stage]!;
}
// How much of its first stage's height a plant shows the moment it comes up, though never less than SPROUT_LEAST cells, so
// it shows at once.
export const FIRST_SPROUT = 0.5;
const SPROUT_LEAST = 0.2;
// How much bigger a living tree is drawn once her magic has made it her home (ADR-0048 D3): as big as its asset, with room for a door.
const HOME_SWELLS = 0.75;
// How far each kind's tip nods over when in trouble, of its height: a shrub is stiffer, a tree hardly bows.
const NODS: Record<PlantKind, number> = { [FLOWER]: 0, [SHRUB]: 0.16, [TREE]: 0.12, [LONG_GRASS]: 0.34 };
// How a flower droops, as far as it is ill (illness): hung all the way, its whole stem leans, its neck bows on that and its
// head on its neck, this far each, in radians, to one side across her view: a crook, with the head at the end of it. As it
// goes over, the head turns about its own stem by HEAD_TURNS, so that it hangs with its back to her, like a bell. A
// seedling's two leaves just flop over, this far.
const STEM_LEANS = 0.12;
const NECK_BOWS = 1.1;
const HEAD_HANGS = 1.4;
const HEAD_TURNS = 1.8;
const LEAVES_FLOP = 1.75;
// Dry, it goes this much of the way to straw, its petals still telling which flower it was, and its head shrivels by this much.
const FLOWER_PALES = 0.6;
const SHRIVELS = 0.22;
// Soaked, it squats, this much broader and lower, and its head hangs this much less far over.
const SQUATS = { broad: 0.3, tall: 0.3 };
const LIGHTER = 0.45;
// A bud draws in this many times as fast as any other last stage.
const BUD_SOONER = 1.7;
// Which way a flower's open face (its +x) is turned: toward her, a little to one side or the other.
const FACES_HER = (AZIMUTH_DEGREES * Math.PI) / 180 - Math.PI / 2;
const FACES_ASIDE = 0.45;
// How much of a tapped plant's spring one gives as it gets well again.
const GLAD = 0.6;
// How far off, in cells, a plant that the water washes away floats at the most, as far as the water lies open that way; and how
// far over it one rides, so that a head on its side stays out of it.
const FLOATS_OFF = 5;
const RIDES = 0.12;
// A plant not drawn for this many of the meadow's ticks is drawn next as it is, with no change still to be seen.
const UNSEEN_TICKS = 20;

// The most of any one kind and stage drawn at once: well past what the limits on what grows near her let stand there, and
// the performance harness's fullest crowd.
const DRAWN_MOST = 640;

export interface MeadowPlants {
  readonly group: Group;
  readonly tufts: InstancedMesh;
  // What grows, one instanced mesh per kind and stage, each named "<art>/<state>".
  readonly growing: Group;
  readonly meshes: readonly InstancedMesh[];
  // Draws the meadow as it is, with every spring and every stage's opening as it stands at this many seconds of real time; given
  // none, with all of them over.
  update(meadow: Meadow, seconds?: number): void;
  // How far her magic has swollen the living tree that is her home, if one is (meadow.ts's home), 0 to 1: drawn so at its next update.
  swell(share: number): void;
  // Starts a plant wiggling now: what a tap on something she planted does.
  wiggle(flower: number, seconds: number): void;
  // How many plants are drawn: one still opening out of its last stage is one, though both are in the meshes.
  count(): number;
  // Whether any plant is still springing or opening, so the drawing must update between the meadow's ticks.
  wiggling(seconds: number): boolean;
  // Where a plant is drawn: its mesh and its instance there.
  drawnAt(flower: number): { mesh: InstancedMesh; index: number };
}

// How tall a plant of a kind stands, in cells, at this much growth: its stages' heights at full size are h0, h1 and
// h2. A first sprout at FIRST_SPROUT of h0 (or SPROUT_LEAST, within h0), growing to h0 at half grown (where the meadow's middle stage starts), on
// to h1 at three quarters and h2 at full size, a straight line between each, so it grows a little every tick.
export function grownHeight(growth: number, [h0, h1, h2]: readonly [number, number, number]): number {
  const first = Math.min(0.8 * h0, Math.max(FIRST_SPROUT * h0, SPROUT_LEAST));
  if (growth < 0.5) return first + (h0 - first) * (growth / 0.5);
  if (growth < 0.75) return h0 + (h1 - h0) * ((growth - 0.5) / 0.25);
  return h1 + (h2 - h1) * Math.min(1, (growth - 0.75) / 0.25);
}

export function buildMeadowPlants(meadow: Meadow, kinds: ArtKinds, ramp: Texture): MeadowPlants {
  const { size } = meadow;
  // As many cells a side as live at once, and all of them.
  const across = meadow.live.maxX - meadow.live.minX;
  const cells = across * across;
  const plantsMost = meadow.flowerX.length;
  const pool = Math.min(DRAWN_MOST, plantsMost);
  const material = bandedMaterial();
  const tufts = kinds.draw("grass-tuft", "lush", cells, tuftGeometry, ramp);
  tufts.frustumCulled = false;
  tufts.geometry.computeBoundingBox();
  const tuftTall = tufts.geometry.boundingBox!.max.y;
  // What turns its blades' own green to straw, and keeps each blade's light and dark.
  const straw = strawTint(tufts.geometry);
  // Each kind's stages, the bloom in each of its colourways, drawn from its art (or its placeholder) in the toon light;
  // and each stage's height at full size, the asset's own times the kind's drawn size.
  const growing = new Group();
  const meshes: InstancedMesh[] = [];
  // How tall each mesh's model stands, its parts with it, and what tells its shader how each plant moves.
  const modelTall: number[] = [];
  const moves: MovingPlants[] = [];
  const stageMesh = new Map<string, number>();
  const heights = {} as Record<PlantKind, [number, number, number]>;
  for (const kind of PLANT_KINDS) {
    const art = PLANT_ART[kind];
    const states = kind === FLOWER ? [...PLANT_STATES[kind], ...BLOOMS.slice(1)] : PLANT_STATES[kind];
    for (const [stage, state] of states.entries()) {
      const mesh = kinds.draw(art, state, pool, () => placeholder(kind, Math.min(stage, BLOOM)), ramp);
      mesh.name = `${art}/${state}`;
      mesh.count = 0;
      mesh.frustumCulled = false;
      stageMesh.set(mesh.name, meshes.length);
      const tops = [mesh, ...partsOf(mesh)].map(({ geometry }) => {
        geometry.computeBoundingBox();
        return geometry.boundingBox!.max.y;
      });
      modelTall.push(Math.max(...tops));
      moves.push(movingPlants(mesh, partsOf(mesh), pool));
      meshes.push(mesh);
      growing.add(mesh);
    }
    heights[kind] = PLANT_STATES[kind].map((state, stage) => modelTall[stageMesh.get(`${art}/${state}`)!]! * DRAWN[kind][stage]!) as [number, number, number];
  }
  // Which of the parts that bend, a neck and a head, each drawing has.
  const bending = meshes.map((mesh) => {
    const has = (name: string): boolean => partsOf(mesh).some((part) => part.name === name);
    return { neck: has("neck"), head: has("head") };
  });
  const meshOf = (flower: number, kind: PlantKind, stage: number): number => {
    const state = kind === FLOWER && stage === BLOOM ? BLOOMS[colourway(meadow.flowerX[flower]!, meadow.flowerY[flower]!)] : PLANT_STATES[kind][stage]!;
    return stageMesh.get(`${PLANT_ART[kind]}/${state}`)!;
  };
  // Where each plant was last drawn: its mesh and its instance there.
  const drawnMesh = new Int16Array(plantsMost).fill(-1);
  const drawnIndex = new Int32Array(plantsMost);
  const group = new Group();
  group.add(tufts, growing);

  // Where in its cell each tuft stands and which way it faces, fixed once so tufts never shuffle as they grow, nor as she
  // walks: the same every `across` cells over the map.
  const random = mulberry32(across);
  const ownX = new Float32Array(cells);
  const ownZ = new Float32Array(cells);
  const ownSize = new Float32Array(cells);
  const ownTurn = Array.from({ length: cells }, () => new Quaternion());
  const up = new Vector3(0, 1, 0);
  for (let own = 0; own < cells; own += 1) {
    ownX[own] = 0.2 + random() * 0.6;
    ownZ[own] = 0.2 + random() * 0.6;
    ownTurn[own]!.setFromAxisAngle(up, random() * Math.PI * 2);
    ownSize[own] = TUFT_LEAST + (1 - TUFT_LEAST) * jitter(ownX[own]!, ownZ[own]!);
  }
  // Each tuft drawn, one to a living cell: the meadow's cell it is in and its place in the world. Grass grows only on the
  // land drawn, short of its rim, and only where the ground is green (ADR-0032): where its cell's ground has browned as
  // far as the tuft's spot, it stands at no height at all. As she walks, a tuft whose cell lives on keeps it.
  let live: Area | undefined;
  const tuftCell = new Int32Array(cells).fill(-1);
  const tuftX = new Float32Array(cells);
  const tuftZ = new Float32Array(cells);
  const ashore = new Uint8Array(cells);
  const tuftDirt = new Float32Array(cells);
  const tuftDrift = new Float32Array(cells);
  // How far the cracks under each stand open; no telling yet, where its cell is new to it.
  const tuftCracks = new Float32Array(cells).fill(NaN);
  function plantTufts(area: Area): void {
    live = area;
    for (let y = area.minY; y < area.maxY; y += 1) {
      for (let x = area.minX; x < area.maxX; x += 1) {
        const tuft = (y % across) * across + (x % across);
        ashore[tuft] = islandEdge(x - area.minX + ownX[tuft]! - across / 2, y - area.minY + ownZ[tuft]! - across / 2) < -0.9 ? 1 : 0;
        if (tuftCell[tuft] === y * size + x) continue;
        tuftCell[tuft] = y * size + x;
        tuftX[tuft] = x + ownX[tuft]! - size / 2;
        tuftZ[tuft] = y + ownZ[tuft]! - size / 2;
        tuftDirt[tuft] = dirtAt(tuftX[tuft]!, tuftZ[tuft]!);
        tuftDrift[tuft] = groundDrift(tuftX[tuft]!, tuftZ[tuft]!);
        tuftCracks[tuft] = NaN;
      }
    }
    shaped = clearedAt = -1;
  }
  // Which tufts would stand in a burrow or a stone: worked out again only when what stands on the land changes, or the land living.
  const covered = new Uint8Array(cells);
  let clearedAt = -1;
  function clearTufts(state: Meadow): void {
    clearedAt = state.changes;
    covered.fill(0);
    const { minX, minY, maxX, maxY } = state.live;
    const clear = ({ x, y, radius }: Footprint): void => {
      for (let row = Math.max(minY, Math.floor(y - radius)); row < Math.min(maxY, y + radius); row += 1) {
        for (let column = Math.max(minX, Math.floor(x - radius)); column < Math.min(maxX, x + radius); column += 1) {
          const tuft = (row % across) * across + (column % across);
          if (Math.hypot(tuftX[tuft]! + size / 2 - x, tuftZ[tuft]! + size / 2 - y) < radius) covered[tuft] = 1;
        }
      }
    };
    for (const { x, y, radius } of state.burrows) clear({ x, y, radius: radius + MOUND_SWELLS });
    for (const thing of state.still) if (ofStone(thing)) clear(thing);
  }
  // A plant in trouble leans across her view, not toward it, which from so high above would hardly show.
  const acrossView = new Vector3(-1, 0, -1).normalize();
  const matrix = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();
  const tint = new Color();
  const droop = new Quaternion();
  const clump = new Quaternion();
  const facing = new Quaternion();
  const bows = new Quaternion();
  const hinge = new Vector3();
  const look: Look = { kind: FLOWER, x: 0, y: 0, height: 0, dry: 0, soaked: 0, hung: 0, over: 0 };
  const move: PlantMove = { tip: 0, middle: 0, foot: 0, tall: 0, dry: 0, soaked: 0, gives: 0, phase: 0 };

  // How high the land stands under each tuft, worked out again only when the land changes.
  const tuftY = new Float32Array(cells);
  let shaped = -1;

  // Each plant drawn, by where it stands, which is its own for good: the stage it was last drawn in and the one before,
  // when that gave way, what last harmed it, and when it was last set swaying and by how much of a tap's.
  const known = new Map<number, Known>();
  // The plants the water is washing away: gone from the meadow, and seen to float off.
  const washing: Washed[] = [];
  let drawing = 0;
  let drawnTicks = -1;
  let stirredTill = -Infinity;
  let standing = 0;

  // Whether nothing under the tufts has changed since they were last drawn, as between the meadow's ticks.
  let tuftsAt: { ticks: number } | undefined;

  // Its cracks as they have opened in the seconds since it was last drawn, or as they stand for good, given none.
  function drawTufts(state: Meadow, since?: number): void {
    for (let tuft = 0; tuft < cells; tuft += 1) {
      const cell = tuftCell[tuft]!;
      const grows = ashore[tuft] === 1 && covered[tuft] === 0 && state.grassHealth[cell]! > 0 && brownness(state.ground[cell]!, tuftDirt[tuft]!, tuftDrift[tuft]!) < 0.5 && sandiness(state.desert[cell]!, tuftDrift[tuft]!) < 0.5;
      const lush = state.grass[cell]!;
      const height = state.puddle[cell] === 1 ? SUNK : (ownSize[tuft]! * tuftHeight(lush)) / tuftTall;
      const breadth = ownSize[tuft]! * tuftBreadth(lush);
      tufts.setMatrixAt(tuft, matrix.compose(at.set(tuftX[tuft]!, tuftY[tuft]!, tuftZ[tuft]!), ownTurn[tuft]!, grows ? scale.set(breadth, height, breadth) : scale.setScalar(0)));
      const was = tuftCracks[tuft]!;
      const cracks = (tuftCracks[tuft] = cracksOpen(was, state.cracked[cell] === 1, state.ground[cell]!, Number.isNaN(was) ? undefined : since));
      tufts.setColorAt(tuft, tint.copy(straw).lerp(WHITE, grassGreen(lush, state.dry[cell]) * (1 - cracks)));
    }
    tufts.count = cells;
    tufts.instanceMatrix.needsUpdate = tufts.instanceColor!.needsUpdate = true;
  }

  // Draws one plant in one of its stages, `broad` and `tall` of its own size there, and gives its instance; -1 if there is no room.
  function drawPlant(which: number, look: Look, broad: number, tall: number): number {
    const mesh = meshes[which]!;
    const index = mesh.count;
    if (index === pool) return -1;
    mesh.count += 1;
    const { kind, x, y, dry, soaked, hung } = look;
    const size = look.height / modelTall[which]!;
    move.tall = look.height * tall;
    if (kind === FLOWER) {
      // Each flower turned a little its own way, and hanging to the side it is turned to. A stem keeps its breadth as its head
      // opens; dried, its head shrivels, and soaked it squats.
      const aside = jitter(y, x) * 2 - 1;
      const side = aside < 0 ? -1 : 1;
      const { neck, head } = bending[which]!;
      facing.setFromAxisAngle(up, FACES_HER + aside * FACES_ASIDE);
      droop.setFromAxisAngle(acrossView, STEM_LEANS * side * hung + look.over);
      // A soaked seedling, all leaves, gives as the other plants do.
      const squat = neck ? soaked : 0;
      move.gives = !neck && soaked > 0 ? 1 : 0;
      const wide = size * (head ? 1 : broad) * (1 + SQUATS.broad * squat);
      move.tall *= 1 - SQUATS.tall * squat;
      mesh.setMatrixAt(index, matrix.compose(at, clump.copy(facing).premultiply(droop), scale.set(wide, size * tall * (1 - SQUATS.tall * squat), wide)));
      const opened = broad * (1 - SHRIVELS * dry);
      if ((hung !== 0 && move.gives === 0) || opened !== 1) {
        // Across her view as it stands, seen from the flower as it is turned.
        hinge.copy(acrossView).applyQuaternion(facing.invert());
        const over = move.gives === 1 ? 0 : side * hung * (1 - LIGHTER * soaked);
        if (neck) posePart(mesh, "neck", index, bows.setFromAxisAngle(hinge, NECK_BOWS * over));
        if (head) {
          bows.setFromAxisAngle(hinge, (neck ? HEAD_HANGS : LEAVES_FLOP) * over);
          if (neck) bows.multiply(clump.setFromAxisAngle(up, HEAD_TURNS * over));
          posePart(mesh, "head", index, bows, opened);
        }
      }
    } else {
      // Each shrub, tree and clump of long grass is given its own turn, so a patch is not one stamp repeated; and long
      // grass a little of its own width and height.
      const turned = jitter(x, y);
      const own = kind === LONG_GRASS ? turned : 1;
      const wide = size * broad * (0.85 + 0.15 * own);
      move.tall *= 0.8 + 0.2 * own;
      move.gives = 1;
      mesh.setMatrixAt(index, matrix.compose(at, clump.setFromAxisAngle(up, turned * Math.PI * 2).premultiply(droop.setFromAxisAngle(acrossView, look.over)), scale.set(wide, size * tall * (0.8 + 0.2 * own), wide)));
    }
    moves[which]!.set(index, move);
    return index;
  }

  const cellOf = (x: number, y: number): number => Math.floor(y) * size + Math.floor(x);

  // Which way a plant loose in the water at (x, y) floats, and how far: the way it lies open the furthest, down the land where
  // two are alike.
  function wayOff(state: Meadow, x: number, y: number): { alongX: number; alongY: number } {
    let best = { alongX: 0, alongY: 0 };
    let furthest = 0;
    for (let turn = 0; turn < 16; turn += 1) {
      const [dx, dy] = [Math.cos((turn * Math.PI) / 8), Math.sin((turn * Math.PI) / 8)];
      let far = 0;
      while (far < FLOATS_OFF && state.open[cellOf(x + dx * (far + 0.5), y + dy * (far + 0.5))] === 1) far += 0.25;
      if (far + 0.2 * dy <= furthest) continue;
      furthest = far + 0.2 * dy;
      best = { alongX: dx * far, alongY: dy * far };
    }
    return best;
  }

  function drawWashed(state: Meadow, plant: Washed, since: number): void {
    const { over, along, soaked, size: share } = washedOff(since);
    const [x, y] = [plant.x + plant.alongX * along, plant.y + plant.alongY * along];
    // Up from the foot it stood on, as it comes loose.
    const afloat = state.heightAt(x, y) + (state.depth[cellOf(x, y)]! + RIDES) * (1 - soaked);
    at.set(x - size / 2, afloat, y - size / 2);
    // Its own turn and size go by where it stood.
    [look.kind, look.x, look.y] = [plant.kind, plant.x, plant.y];
    look.height = plant.height * share;
    [look.dry, look.soaked, look.hung] = [0, soaked, soaked];
    look.over = over;
    [move.tip, move.middle, move.foot, move.dry, move.soaked, move.phase] = [0, 0, afloat, 0, soaked, plant.x + plant.y];
    drawPlant(plant.which, look, 1, 1);
  }

  let swollen = 0;
  function update(state: Meadow, seconds?: number): void {
    if (state.live !== live) plantTufts(state.live);
    const same = seconds !== undefined && tuftsAt?.ticks === state.ticks && state.landChanges === shaped && state.changes === clearedAt;
    if (state.landChanges !== shaped) {
      shaped = state.landChanges;
      for (let tuft = 0; tuft < cells; tuft += 1) tuftY[tuft] = state.heightAt(tuftX[tuft]! + size / 2, tuftZ[tuft]! + size / 2);
    }
    if (state.changes !== clearedAt) clearTufts(state);
    if (!same) drawTufts(state, seconds === undefined || tuftsAt === undefined ? undefined : (state.ticks - tuftsAt.ticks) * TICK_SECONDS);
    tuftsAt = { ticks: state.ticks };

    for (const mesh of meshes) mesh.count = 0;
    // Drawn after a long while (a page just opened, or run on), all stands as it is, with no change still to be seen.
    const now = seconds ?? 0;
    const watched = seconds !== undefined && state.ticks >= drawnTicks && state.ticks - drawnTicks <= UNSEEN_TICKS;
    drawnTicks = state.ticks;
    drawing += 1;
    standing = 0;
    const { minX, minY, maxX, maxY } = state.live;
    for (let flower = 0; flower < state.flowerCount; flower += 1) {
      drawnMesh[flower] = -1;
      const [x, y] = [state.flowerX[flower]!, state.flowerY[flower]!];
      if (x < minX || y < minY || x >= maxX || y >= maxY) continue;
      const kind = state.flowerKind[flower] as PlantKind;
      const harm = state.harm(flower);
      const which = meshOf(flower, kind, state.stage(flower));
      let own = known.get(placeOf(x, y));
      if (own === undefined) known.set(placeOf(x, y), (own = { which, last: -1, changedAt: -Infinity, harm, stirredAt: -Infinity, stirred: 0, drawing, kind, x, y, height: 0, afloat: false }));
      const seen = watched && own.drawing === drawing - 1;
      own.drawing = drawing;
      if (own.which !== which) {
        own.last = own.which;
        own.which = which;
        own.changedAt = seen ? now : -Infinity;
        if (seen) stirredTill = Math.max(stirredTill, now + UNFOLD_SECONDS);
      }
      if (seen && own.harm !== HEALTHY && harm === HEALTHY) stir(own, now, GLAD);
      own.harm = harm;

      const lost = harm === HEALTHY ? 0 : 1 - state.flowerHealth[flower]!;
      const ill = illness(lost);
      const spring = springAt(kind, now - own.stirredAt);
      const unfolds = unfolding(now - own.changedAt);
      const leaning = (jitter(y, x) < 0.5 ? -1 : 1) * (kind === FLOWER ? 0 : NODS[kind] * ill);
      own.afloat = harm === DROWNING && state.open[cellOf(x, y)] === 1;
      const sunk = own.afloat ? 1 : sinking(lost);
      const land = state.heightAt(x, y);
      at.set(x - size / 2, land, y - size / 2);
      look.kind = kind;
      look.x = x;
      look.y = y;
      const swells = kind === TREE && state.home !== undefined && x === state.home.x && y === state.home.y ? 1 + HOME_SWELLS * swollen : 1;
      look.height = grownHeight(state.flowerGrowth[flower]!, heights[kind]) * sunk * swells;
      own.height = look.height;
      look.hung = ill;
      look.over = 0;
      look.dry = harm === WILTING ? ill : 0;
      look.soaked = harm === DROWNING ? ill : 0;
      move.tip = spring.tip * own.stirred + leaning;
      move.middle = spring.middle * own.stirred;
      move.foot = land;
      // A dried flower keeps enough of its petals' colour to tell which it was.
      move.dry = look.dry * (kind === FLOWER ? FLOWER_PALES : 1);
      move.soaked = look.soaked;
      move.phase = x + y;
      const index = drawPlant(which, look, unfolds.broad, unfolds.tall);
      if (index < 0) continue;
      drawnMesh[flower] = which;
      drawnIndex[flower] = index;
      standing += 1;
      // The last stage, as tall as it stood, drawing in as the next opens out of it; a bud the sooner, lost behind its petals.
      const bud = own.last >= 0 && bending[own.last]!.neck;
      const last = bud ? unfolding((now - own.changedAt) * BUD_SOONER).last : unfolds.last;
      if (unfolds.last === undefined || own.last < 0) own.lastHeight = look.height / sunk;
      else if (last !== undefined) {
        if (own.lastHeight !== undefined) look.height = own.lastHeight * sunk;
        drawPlant(own.last, look, bud ? last.broad ** 2 : last.broad, last.tall);
      }
    }
    if (!watched) washing.length = 0;
    for (const [place, own] of known) {
      if (own.drawing === drawing) continue;
      known.delete(place);
      if (watched && own.afloat && own.drawing === drawing - 1 && own.x >= minX && own.y >= minY && own.x < maxX && own.y < maxY) {
        washing.push({ ...own, ...wayOff(state, own.x, own.y), from: now });
        stirredTill = Math.max(stirredTill, now + WASHED_OFF_SECONDS);
      }
    }
    for (let k = washing.length - 1; k >= 0; k -= 1) {
      if (now - washing[k]!.from >= WASHED_OFF_SECONDS) washing.splice(k, 1);
      else drawWashed(state, washing[k]!, now - washing[k]!.from);
    }
    for (const [which, mesh] of meshes.entries()) {
      mesh.visible = mesh.count > 0;
      sendOnly(mesh.instanceMatrix, mesh.count);
      for (const attribute of moves[which]!.attributes) sendOnly(attribute, mesh.count);
      // A part that has been bent has instances of its own.
      for (const part of partsOf(mesh)) if (part.instanceMatrix !== mesh.instanceMatrix) sendOnly(part.instanceMatrix, mesh.count);
    }
  }

  function swell(share: number): void {
    swollen = share;
  }

  function stir(own: Known, seconds: number, much: number): void {
    own.stirredAt = seconds;
    own.stirred = much;
    stirredTill = Math.max(stirredTill, seconds + SPRING_SECONDS);
  }

  update(meadow);
  return {
    swell,
    group,
    tufts,
    growing,
    meshes,
    update,
    count: () => standing,
    drawnAt: (flower) => ({ mesh: meshes[drawnMesh[flower]!]!, index: drawnIndex[flower]! }),
    wiggle(flower, seconds) {
      const own = known.get(placeOf(meadow.flowerX[flower]!, meadow.flowerY[flower]!));
      if (own !== undefined) stir(own, seconds, 1);
    },
    wiggling: (seconds) => seconds <= stirredTill,
  };
}

// What is remembered of a plant from one drawing to the next.
interface Known {
  which: number;
  last: number;
  lastHeight?: number;
  changedAt: number;
  harm: Harm;
  stirredAt: number;
  stirred: number;
  drawing: number;
  // What it is, where, and how tall it was last drawn; and whether it was drowning in open water then.
  kind: PlantKind;
  x: number;
  y: number;
  height: number;
  afloat: boolean;
}

// A plant the water is washing away: since when, and how far it floats in all, each way.
interface Washed extends Known {
  from: number;
  alongX: number;
  alongY: number;
}

// How one plant looks now, whichever of its stages it is drawn in.
interface Look {
  kind: PlantKind;
  x: number;
  y: number;
  height: number;
  dry: number;
  soaked: number;
  hung: number;
  // How far over it lies across her view, in radians: washed away, it floats on its side.
  over: number;
}

// One number for a place on the meadow.
function placeOf(x: number, y: number): number {
  return x * 65536 + y;
}

function sendOnly(attribute: BufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = count > 0;
}

// A drawn thing's moving parts, each its own mesh.
function partsOf(mesh: InstancedMesh): InstancedMesh[] {
  return Object.values((mesh.userData.parts ?? {}) as Record<string, InstancedMesh>);
}

// The short grass's placeholder while it has no accepted asset: three flat blades leaning out from the middle, one unit
// tall, in two greens.
function tuftGeometry(): BufferGeometry {
  const shape = new Shape();
  // The painted grass's own greens, a shade deeper and brighter, so tufts read as its blades rather than apart from it.
  const greens = [new Color("#5a8a3f"), new Color("#7ba658")];
  for (let blade = 0; blade < 3; blade += 1) {
    const turn = (blade * Math.PI * 2) / 3;
    const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
    const [sx, sz] = [-dz * 0.06, dx * 0.06];
    shape.triangle([-sx, 0, -sz], [sx, 0, sz], [dx * 0.12, 1, dz * 0.12], greens[blade % 2]!);
  }
  return shape.geometry();
}

const WHITE = new Color(1, 1, 1);
// The tint that turns blades of these colours, on the whole, to straw.
function strawTint(blades: BufferGeometry): Color {
  const own = blades.getAttribute("color");
  const mean = new Color(0, 0, 0);
  for (let i = 0; i < own.count; i += 1) mean.setRGB(mean.r + own.getX(i) / own.count, mean.g + own.getY(i) / own.count, mean.b + own.getZ(i) / own.count);
  const { r, g, b } = GROUND_PALETTE.straw;
  return new Color(r / mean.r, g / mean.g, b / mean.b).multiplyScalar(TUFT_STRAW);
}

// Which of the bloom's colourways a flower at (x, y) opens in: fixed by where it stands, so it keeps its colour when
// the pool is reordered.
function colourway(x: number, y: number): number {
  return Math.floor(jitter(x, y) * BLOOMS.length) % BLOOMS.length;
}

// A number 0 to 1 fixed by where a plant stands.
function jitter(x: number, y: number): number {
  const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return hash - Math.floor(hash);
}

// The placeholder of a kind's stage while it has no accepted asset, at about the asset's size: the code-drawn daisy,
// and for the shrub and tree a leafy mound and a crown on a stem.
function placeholder(kind: PlantKind, stage: number): BufferGeometry {
  if (kind === LONG_GRASS) return longGrassGeometry().scale(...([0.3, 0.55, 0.85].map((h) => [h, h, h])[stage] as [number, number, number]));
  if (kind === FLOWER) return flowerGeometry().scale(...([0.15, 0.36, 0.4].map((h) => [h, h, h])[stage] as [number, number, number]));
  const height = kind === SHRUB ? [0.2, 0.45, 0.8][stage]! : [0.6, 1.4, 2.5][stage]!;
  const shape = new Shape();
  const leaf = new Color("#5a7f4c");
  const bark = new Color("#7b4a37");
  const crownLow = kind === SHRUB ? 0 : 0.45;
  if (kind === TREE) shape.triangle([-0.06, 0, 0], [0.06, 0, 0], [0, crownLow + 0.1, 0], bark);
  const sides = 7;
  for (let k = 0; k < sides; k += 1) {
    const [a, b] = [(k * Math.PI * 2) / sides, ((k + 1) * Math.PI * 2) / sides];
    const rim = (t: number): number[] => [Math.cos(t) * 0.4, (crownLow + 1) / 2, Math.sin(t) * 0.4];
    shape.triangle([0, crownLow, 0], rim(a), rim(b), leaf);
    shape.triangle([0, 1, 0], rim(b), rim(a), leaf);
  }
  return shape.geometry().scale(height, height, height);
}

// A clump of long grass one unit tall: eleven tall blades, deeper than the tufts' greens so it stands out of them,
// leaning out from the middle at their own angles, and three seed heads in ripe straw over them.
function longGrassGeometry(): BufferGeometry {
  const shape = new Shape();
  const greens = [new Color("#4a7a35"), new Color("#6c9a48"), new Color("#3f6b30")];
  const seed = new Color("#d9c27a");
  for (let blade = 0; blade < 11; blade += 1) {
    const turn = (blade * Math.PI * 2) / 11 + (blade % 2) * 0.4;
    const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
    const [sx, sz] = [-dz * 0.06, dx * 0.06];
    const [lean, tall] = [0.15 + (blade % 3) * 0.12, 0.7 + ((blade * 5) % 4) * 0.08];
    shape.triangle([dx * 0.05 - sx, 0, dz * 0.05 - sz], [dx * 0.05 + sx, 0, dz * 0.05 + sz], [dx * lean, tall, dz * lean], greens[blade % greens.length]!);
  }
  for (let head = 0; head < 3; head += 1) {
    const turn = (head * Math.PI * 2) / 3 + 0.5;
    const [dx, dz] = [Math.cos(turn) * 0.12, Math.sin(turn) * 0.12];
    shape.triangle([dx - 0.02, 0, dz], [dx + 0.02, 0, dz], [dx * 1.3, 0.85, dz * 1.3], greens[0]!);
    shape.triangle([dx * 1.3 - 0.05, 0.82, dz * 1.3], [dx * 1.3 + 0.05, 0.82, dz * 1.3], [dx * 1.4, 1, dz * 1.4], seed);
    shape.triangle([dx * 1.3, 0.82, dz * 1.3 - 0.05], [dx * 1.3, 0.82, dz * 1.3 + 0.05], [dx * 1.4, 1, dz * 1.4], seed);
  }
  return shape.geometry();
}

// A daisy one unit tall: a thin stem in the kit's deeper grass, a ring of white petals and a golden middle, the
// palette's kit-grass-deep, petal-white and bloom-centre (the art asset's own petals and centre).
function flowerGeometry(): BufferGeometry {
  const shape = new Shape();
  const stem = new Color("#5a7f4c");
  const petal = new Color("#fbf5ea");
  const middle = new Color("#f2b33d");
  shape.triangle([-0.03, 0, 0], [0.03, 0, 0], [0, 0.85, 0], stem);
  shape.triangle([0, 0, -0.03], [0, 0, 0.03], [0, 0.85, 0], stem);
  const petals = 8;
  for (let k = 0; k < petals; k += 1) {
    const a = (k * Math.PI * 2) / petals;
    const b = ((k + 0.5) * Math.PI * 2) / petals;
    shape.triangle([0, 0.85, 0], [Math.cos(a) * 0.12, 0.86, Math.sin(a) * 0.12], [Math.cos(b) * 0.3, 0.9, Math.sin(b) * 0.3], petal);
    shape.triangle([0, 0.85, 0], [Math.cos(b) * 0.3, 0.9, Math.sin(b) * 0.3], [Math.cos(a + Math.PI / 4) * 0.12, 0.86, Math.sin(a + Math.PI / 4) * 0.12], petal);
  }
  for (let k = 0; k < 6; k += 1) {
    const a = (k * Math.PI * 2) / 6;
    const b = ((k + 1) * Math.PI * 2) / 6;
    shape.triangle([0, 0.95, 0], [Math.cos(a) * 0.1, 0.9, Math.sin(a) * 0.1], [Math.cos(b) * 0.1, 0.9, Math.sin(b) * 0.1], middle);
  }
  return shape.geometry();
}

// Collects flat-coloured, two-sided triangles into a geometry.
class Shape {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];

  triangle(a: readonly number[], b: readonly number[], c: readonly number[], colour: Color): void {
    for (const corner of [a, b, c, a, c, b]) {
      this.positions.push(...corner);
      this.colours.push(colour.r, colour.g, colour.b);
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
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
