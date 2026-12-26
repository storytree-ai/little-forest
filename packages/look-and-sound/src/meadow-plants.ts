import { type BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Quaternion, type Texture, Vector3 } from "three";

import { BLOOM, FLOWER, HEALTHY, LONG_GRASS, PLANT_KINDS, SHRUB, TREE, WILTING, type Area, type Meadow, type PlantKind } from "@little-forest/meadow/meadow";

import { type ArtKinds, posePart } from "./art-kinds.ts";
import { islandEdge } from "./island.ts";
import { dirtAt } from "@little-forest/meadow/dirt";

import { AZIMUTH_DEGREES, bandedMaterial, brownness, groundDrift, sandiness } from "./meadow-stage.ts";

// The meadow's plants: a tuft of short grass, the art factory's own (ADR-0045 D1), in every cell of green ground (none in the
// water she made), standing taller and fuller where the grass is lusher (and sunk under a puddle); and what grows, the flowers that open by
// themselves in lush grass (ADR-0039) and the long grass, shrubs and saplings that grow into trees which lush green grows
// by itself (ADR-0038 D3), each drawn from the art factory's own asset in its stage (each clump of long grass a
// little its own size by where it stands), growing in sight from a small first sprout to full size:
// within each stage it grows a little every tick, and each stage takes over from the last at the height that one
// reached, so it never jumps. A plant in trouble leans over and fades into its
// trouble's colour as its health falls, a soggy violet drooping in a puddle, a dry autumn brown wilting in drought, and
// straightens again as it recovers. A flower stands with its open face turned toward her, and in trouble keeps its stem
// standing while its neck bows and its head sinks and hangs, whichever stage it is at (ADR-0043 D5, ADR-0045 D1). Cracked ground shows its cracks, till the sand of a desert buries them. One instanced mesh per
// kind and stage, so the whole meadow is a handful of draw calls whatever grows in it. Only what grows on the meadow's
// living cells, round where she is, is drawn (ADR-0040 D5), more than fills her screen.

// A tuft's height in cells, from grazed bare to lush.
const TUFT_LOW = 0.12;
const TUFT_HIGH = 0.46;
// How broad it is drawn, of its asset's own breadth, from grazed bare to lush: lush, they fill much of the ground between them.
const TUFT_NARROW = 0.6;
const TUFT_BROAD = 1.6;
// The least of that height and breadth a tuft has as its own, so that the grass is not one stamp repeated.
const TUFT_LEAST = 0.78;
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
// last); 1 for what is no plant. For the art factory's line-up, which shows things as the game does.
export function drawnScale(art: string, state: string): number {
  const kind = PLANT_KINDS.find((each) => PLANT_ART[each] === art);
  if (kind === undefined) return 1;
  const stage = PLANT_STATES[kind].indexOf(state);
  return DRAWN[kind][stage === -1 ? BLOOM : stage]!;
}
// How much of its first stage's height a plant shows the moment it comes up, though never less than SPROUT_LEAST cells, so
// it shows at once.
export const FIRST_SPROUT = 0.5;
const SPROUT_LEAST = 0.2;
// How far each kind leans when in trouble, of a flower's lean: a shrub stiffer, a tree hardly at all.
const DROOP: Record<PlantKind, number> = { [FLOWER]: 1, [SHRUB]: 0.6, [TREE]: 0.25, [LONG_GRASS]: 0.8 };
// Each harm's colour, by the meadow's harm (HEALTHY, DROWNING, WILTING): nothing else in the meadow wears either.
export const HARM_TINT = [undefined, new Color("#7d6fa8"), new Color("#8a6238")] as const;
// A plant in trouble leans this far at once, and up to DROOP_MOST as its health runs out; it wears its harm's colour
// fully by FADED health lost.
const DROOP_FIRST = 0.25;
const DROOP_MOST = 1.2;
const FADED = 0.25;
// How a flower droops: it nods this much of the way at once, hangs most of the way by the time it has lost HUNG_BY of its
// health, and sinks the last of it to its end. Hung all the way, its whole stem leans, its neck bows on that and its
// head on its neck, this far each, in radians, to one side across her view: a crook, with the head at the end of it. As it
// goes over, the head turns about its own stem by HEAD_TURNS, so that it hangs with its back to her, like a bell. A
// seedling's two leaves just flop over, this far.
const NODS = 0.35;
const HUNG = 0.85;
const HUNG_BY = 0.35;
const STEM_LEANS = 0.12;
const NECK_BOWS = 1.1;
const HEAD_HANGS = 1.4;
const HEAD_TURNS = 1.8;
const LEAVES_FLOP = 1.75;
// Its colour as it dries: paler and straw-coloured, its petals still telling which flower it was.
const FLOWER_DRY = new Color(0.8, 0.73, 0.58);
// Which way a flower's open face (its +x) is turned: toward her, a little to one side or the other.
const FACES_HER = (AZIMUTH_DEGREES * Math.PI) / 180 - Math.PI / 2;
const FACES_ASIDE = 0.45;
// A plant she taps wiggles: a quick sway from its root that dies away, in seconds, and how far it leans at first.
const WIGGLE_SECONDS = 0.8;
const WIGGLE_LEAN = 0.35;
const WIGGLE_SPEED = 18;

// Sand buries the cracks in ground this far turned to desert.
const BURIED = 0.5;

// The most of any one kind and stage drawn at once: well past what the limits on what grows near her let stand there, and
// the performance harness's fullest crowd.
const DRAWN_MOST = 640;

export interface MeadowPlants {
  readonly group: Group;
  readonly tufts: InstancedMesh;
  // What grows, one instanced mesh per kind and stage, each named "<art>/<state>".
  readonly growing: Group;
  readonly meshes: readonly InstancedMesh[];
  readonly cracks: InstancedMesh;
  // Draws the meadow as it is, with any wiggles as they stand at this many seconds of real time.
  update(meadow: Meadow, seconds?: number): void;
  // Starts a plant wiggling now: what a tap on something she planted does.
  wiggle(flower: number, seconds: number): void;
  // Whether any plant is still wiggling, so the drawing must update between the meadow's ticks.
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
  const cracks = new InstancedMesh(crackGeometry(), material, cells);
  cracks.count = 0;
  // Each kind's stages, the bloom in each of its colourways, drawn from its art (or its placeholder) in the toon light;
  // and each stage's height at full size, the asset's own times the kind's drawn size.
  const growing = new Group();
  const meshes: InstancedMesh[] = [];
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
      meshes.push(mesh);
      growing.add(mesh);
    }
    heights[kind] = PLANT_STATES[kind].map((state, stage) => {
      const body = meshes[stageMesh.get(`${art}/${state}`)!]!;
      const tops = [body, ...partsOf(body)].map(({ geometry }) => {
        geometry.computeBoundingBox();
        return geometry.boundingBox!.max.y;
      });
      return Math.max(...tops) * DRAWN[kind][stage]!;
    }) as [number, number, number];
  }
  // The parts of a flower's drawing that bend, by the start of their names (each ends in its state's, as the art names them).
  const bending = meshes.map((mesh) => {
    const named = (start: string): string | undefined => partsOf(mesh).find((part) => part.name.startsWith(start))?.name;
    return { neck: named("neck"), head: named("head") };
  });
  const meshOf = (flower: number, kind: PlantKind, stage: number): number => {
    const state = kind === FLOWER && stage === BLOOM ? BLOOMS[colourway(meadow.flowerX[flower]!, meadow.flowerY[flower]!)] : PLANT_STATES[kind][stage]!;
    return stageMesh.get(`${PLANT_ART[kind]}/${state}`)!;
  };
  // Where each plant was last drawn: its mesh and its instance there.
  const drawnMesh = new Int16Array(plantsMost).fill(-1);
  const drawnIndex = new Int32Array(plantsMost);
  const group = new Group();
  group.add(tufts, growing, cracks);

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
      }
    }
    watered = shaped = -1;
  }
  const still = new Quaternion();
  const lean = new Quaternion();
  const sideways = new Vector3(1, 0, -1).normalize();
  // A plant in trouble leans across her view, not toward it, which from so high above would hardly show.
  const acrossView = new Vector3(-1, 0, -1).normalize();
  const wiggledAt = new Float32Array(meadow.flowerX.length).fill(-Infinity);
  let lastWiggle = -Infinity;
  const matrix = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();
  const droop = new Quaternion();
  const clump = new Quaternion();
  const facing = new Quaternion();
  const bows = new Quaternion();
  const hinge = new Vector3();
  const tint = new Color();

  // Which tufts stand in the water, worked out again only when it changes; and
  // how high the land stands under each, again only when the land changes.
  const drowned = new Uint8Array(cells);
  const tuftY = new Float32Array(cells);
  let watered = -1;
  let shaped = -1;

  function update(state: Meadow, seconds = 0): void {
    if (state.live !== live) plantTufts(state.live);
    if (state.waterChanges !== watered) {
      watered = state.waterChanges;
      for (let tuft = 0; tuft < cells; tuft += 1) drowned[tuft] = state.open[tuftCell[tuft]!]!;
    }
    if (state.landChanges !== shaped) {
      shaped = state.landChanges;
      for (let tuft = 0; tuft < cells; tuft += 1) tuftY[tuft] = state.heightAt(tuftX[tuft]! + size / 2, tuftZ[tuft]! + size / 2);
    }
    let cracked = 0;
    for (let tuft = 0; tuft < cells; tuft += 1) {
      const cell = tuftCell[tuft]!;
      const grows = ashore[tuft] === 1 && drowned[tuft] === 0 && brownness(state.ground[cell]!, tuftDirt[tuft]!, tuftDrift[tuft]!) < 0.5 && sandiness(state.desert[cell]!, tuftDrift[tuft]!) < 0.5;
      const lush = state.grass[cell]!;
      const height = state.puddle[cell] === 1 ? SUNK : (ownSize[tuft]! * (TUFT_LOW + (TUFT_HIGH - TUFT_LOW) * lush)) / tuftTall;
      const breadth = ownSize[tuft]! * (TUFT_NARROW + (TUFT_BROAD - TUFT_NARROW) * lush);
      tufts.setMatrixAt(tuft, matrix.compose(at.set(tuftX[tuft]!, tuftY[tuft]!, tuftZ[tuft]!), ownTurn[tuft]!, grows ? scale.set(breadth, height, breadth) : scale.setScalar(0)));
      if (state.cracked[cell] !== 1 || state.desert[cell]! > BURIED) continue;
      const [x, y] = [(cell % size) + 0.5, Math.floor(cell / size) + 0.5];
      cracks.setMatrixAt(cracked, matrix.compose(at.set(x - size / 2, state.heightAt(x, y), y - size / 2), ownTurn[tuft]!, scale.set(1, 1, 1)));
      cracked += 1;
    }
    tufts.count = cells;
    tufts.instanceMatrix.needsUpdate = true;
    cracks.count = cracked;
    send(cracks);

    for (const mesh of meshes) mesh.count = 0;
    const { minX, minY, maxX, maxY } = state.live;
    for (let flower = 0; flower < state.flowerCount; flower += 1) {
      drawnMesh[flower] = -1;
      if (state.flowerX[flower]! < minX || state.flowerY[flower]! < minY || state.flowerX[flower]! >= maxX || state.flowerY[flower]! >= maxY) continue;
      const kind = state.flowerKind[flower] as PlantKind;
      const stage = state.stage(flower);
      const harm = state.harm(flower);
      const lost = 1 - state.flowerHealth[flower]!;
      const which = meshOf(flower, kind, stage);
      const mesh = meshes[which]!;
      const index = mesh.count;
      if (index === pool) continue;
      mesh.count += 1;
      drawnMesh[flower] = which;
      drawnIndex[flower] = index;
      const stageHeight = heights[kind][stage] / DRAWN[kind][stage]!;
      const grown = grownHeight(state.flowerGrowth[flower]!, heights[kind]) / (stageHeight > 0 ? stageHeight : 1);
      at.set(state.flowerX[flower]! - size / 2, state.heightAt(state.flowerX[flower]!, state.flowerY[flower]!), state.flowerY[flower]! - size / 2);
      const since = seconds - wiggledAt[flower]!;
      const turn = since >= 0 && since < WIGGLE_SECONDS ? lean.setFromAxisAngle(sideways, WIGGLE_LEAN * (1 - since / WIGGLE_SECONDS) * Math.sin(since * WIGGLE_SPEED)) : still;
      tint.setRGB(1, 1, 1);
      // Each flower turned a little its own way, and hanging to the side it is turned to.
      const aside = jitter(state.flowerY[flower]!, state.flowerX[flower]!) * 2 - 1;
      const hung = kind === FLOWER && harm !== HEALTHY ? (aside < 0 ? -1 : 1) * hanging(lost) : 0;
      if (harm !== HEALTHY) {
        const leans = kind === FLOWER ? STEM_LEANS * hung : DROOP[kind] * (DROOP_FIRST * Math.min(1, lost * 20) + (DROOP_MOST - DROOP_FIRST) * lost);
        droop.setFromAxisAngle(acrossView, leans).multiply(turn);
        tint.lerp(kind === FLOWER && harm === WILTING ? FLOWER_DRY : HARM_TINT[harm]!, Math.min(1, lost / FADED));
      }
      const stands = harm === HEALTHY ? turn : droop;
      if (kind === FLOWER) {
        facing.setFromAxisAngle(up, FACES_HER + aside * FACES_ASIDE);
        mesh.setMatrixAt(index, matrix.compose(at, clump.copy(facing).premultiply(stands), scale.setScalar(grown)));
        mesh.setColorAt(index, tint);
        if (hung !== 0) {
          // Across her view as it stands, seen from the flower as it is turned.
          facing.invert();
          hinge.copy(acrossView).applyQuaternion(facing);
          const { neck, head } = bending[which]!;
          if (neck !== undefined) posePart(mesh, neck, index, bows.setFromAxisAngle(hinge, NECK_BOWS * hung));
          if (head !== undefined) {
            bows.setFromAxisAngle(hinge, (neck === undefined ? LEAVES_FLOP : HEAD_HANGS) * hung);
            if (neck !== undefined) bows.multiply(clump.setFromAxisAngle(up, HEAD_TURNS * hung));
            posePart(mesh, head, index, bows);
          }
        }
        continue;
      }
      // Each shrub, tree and clump of long grass is given its own turn, so a patch is not one stamp repeated; and long
      // grass a little of its own width and height.
      const turned = jitter(state.flowerX[flower]!, state.flowerY[flower]!);
      const own = kind === LONG_GRASS ? turned : 1;
      const twist = clump.setFromAxisAngle(up, turned * Math.PI * 2).premultiply(stands);
      mesh.setMatrixAt(index, matrix.compose(at, twist, scale.set(grown * (0.85 + 0.15 * own), grown * (0.8 + 0.2 * own), grown * (0.85 + 0.15 * own))));
      mesh.setColorAt(index, tint);
    }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0;
      send(mesh);
      // A part that has been bent has instances of its own.
      for (const part of partsOf(mesh)) if (part.instanceMatrix !== mesh.instanceMatrix) sendOnly(part.instanceMatrix, mesh.count);
    }
  }

  update(meadow);
  return {
    group,
    tufts,
    growing,
    meshes,
    cracks,
    update,
    drawnAt: (flower) => ({ mesh: meshes[drawnMesh[flower]!]!, index: drawnIndex[flower]! }),
    wiggle(flower, seconds) {
      wiggledAt[flower] = seconds;
      lastWiggle = seconds;
    },
    wiggling: (seconds) => seconds - lastWiggle <= WIGGLE_SECONDS,
  };
}

// Sends the GPU only the instances a mesh draws, not all it has room for.
function send(mesh: InstancedMesh): void {
  for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (attribute !== null) sendOnly(attribute, mesh.count);
  }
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

// How far a flower that has lost this much of its health hangs, 0 upright to 1 hung.
function hanging(lost: number): number {
  return NODS * Math.min(1, lost * 20) + (HUNG - NODS) * Math.min(1, lost / HUNG_BY) + (1 - HUNG) * lost;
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

// Dry cracks across a cell of baked ground: a few dark, zigzagging lines lying just on top of it.
function crackGeometry(): BufferGeometry {
  const shape = new Shape();
  const dark = new Color("#8a6a3e");
  const lines = [
    [[-0.42, -0.1], [-0.15, 0.05], [0.05, -0.12], [0.3, 0.08], [0.45, 0.02]],
    [[-0.15, 0.05], [-0.1, 0.3], [0.02, 0.45]],
    [[0.05, -0.12], [0.12, -0.32], [0.05, -0.45]],
  ];
  for (const line of lines) {
    for (let k = 1; k < line.length; k += 1) {
      const [ax, az] = line[k - 1]!;
      const [bx, bz] = line[k]!;
      const length = Math.hypot(bx! - ax!, bz! - az!);
      const [nx, nz] = [(-(bz! - az!) / length) * 0.025, ((bx! - ax!) / length) * 0.025];
      shape.triangle([ax! - nx, 0.1, az! - nz], [ax! + nx, 0.1, az! + nz], [bx! + nx, 0.1, bz! + nz], dark);
      shape.triangle([ax! - nx, 0.1, az! - nz], [bx! + nx, 0.1, bz! + nz], [bx! - nx, 0.1, bz! - nz], dark);
    }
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
