import { TICK_SECONDS } from "./clock.ts";
import { DIRT_HALF, dirtAt } from "./dirt.ts";
import { createSpatialGrid } from "./spatial-grid.ts";
import {
  heightAt,
  hole,
  HOLE_DEPTH,
  HOLE_DRY,
  HOLE_FILL,
  HOLE_JOIN,
  HOLE_RADIUS,
  HOLE_WET,
  HOLES_MOST,
  hollowsOf,
  nearestShore,
  POOL_CELL,
  POOL_DRY,
  POOL_FILL,
  POOL_MOST,
  poolCells,
  streamIn,
  SUN_DRYING,
  waterDistance,
  type WaterBody,
} from "./water.ts";

// The living meadow, headless: a square of cells, each with its ground (brown dirt to lush green), its grass, soil
// water and sunlight, and a pool of plants: the flowers that open by themselves in lush grass (ADR-0039) and the
// flowers they seed, and the long grass, shrubs and saplings that grow into trees which lush green grows by itself
// (ADR-0038 D3), each with its kind, its health and whether it was sown (only a test or the harness sows). Green spreads from green where there is water. A flower's bloom sets seed,
// faster the more bees and butterflies visit it, and its seed sprouts on free, comfortable green ground nearby with
// enough water, greening the ground round it. Her weather, rain or sun over the whole forest, moves the water; too much
// or too little of it, held for a while, makes a puddle or cracks the ground, and the plants there droop or wilt, then
// die. Structure of arrays in typed arrays, so a minute of forest runs in milliseconds and a test can read every cell.
// It advances only by tick(), one fixed step of the clock, and draws on nothing but its seed.

// How many cells a side of the meadow has: one per ground cell of the stage.
export const MEADOW_SIZE = 48;

// Grass never falls below its floor (roots survive), so bare ground always regrows: no permanent dead ground. Rounded
// to what a Float32Array holds, so a cell at the floor is exactly the floor.
export const GRASS_FLOOR = Math.fround(0.08);
// The most grass the best-watered, sunniest cell holds.
export const GRASS_MOST = 0.95;
// Logistic growth rate per second: a bare cell is meadow again in about half a minute.
export const GRASS_GROWTH = 0.15;
// How fast grass above what its ground can hold dies back, per second: slower than it grows, so trouble shows for a
// minute or so and can be undone.
export const GRASS_DIEBACK = 0.04;
// Grass eaten goes back to dirt (ADR-0038 D4; Mick, voice.note_1c3e09182658: "when the bunnies eat the grass, the grass
// disappears"): the ground browns by GRAZED_BROWNS for each of grass eaten, so a lush cell eaten to its floor is dirt.
// It greens again only as green does: from the green beside it where there is water, or by her greening.
export const GRAZED_BROWNS = 1 / (GRASS_MOST - GRASS_FLOOR);

// The living ground (ADR-0032, ADR-0038 D3): each cell's ground is somewhere between brown dirt (0) and lush green (1),
// and below BROWNING its grass grows only as far as its ground is green, so grass on browning ground dies back and the
// rabbits find less there. A fresh forest opens mostly dirt, at DIRT_GROUND: green only in a few of its wetter hollows
// (where the water's wave rises past GREEN_START) and where she starts, and brown in the dirt patches. Ground at
// GREEN_GROUND or more is green: a seed takes there. Where she greens, the spirit greens a disc this wide (radius,
// in cells), a dirt patch's width: all green out to GREEN_FULL, less so toward its edge, never browning any of it, its
// grass lush at once; and it plants nothing.
export const GREEN_RADIUS = 2.6;
export const GREEN_FULL = 1.6;
export const DIRT_GROUND = 0;
export const GREEN_GROUND = 0.8;
export const BROWNING = 0.8;
const GREEN_START = 0.4;
// Ground whose water is below GROUND_DRY fades toward brown, at GROUND_FADE a second for each step of water below the
// line: very, very slowly, so a dry corner browns over minutes (ADR-0008: a slow, reversible system consequence, never
// her doing). Ground wetter than GROUND_WET (rain kept up, beside her water, a wet hollow) greens from the green beside
// it: grass spreads from grass (ADR-0038 D3), at up to GROUND_SPREAD a second, as much more as the four cells round it
// are green past SPREAD_FROM, fully once the water is SPREAD_WETTER over the line. So the more grass there is, the
// faster it spreads, and wet dirt with no green beside it stays dirt. Between the two lines the ground holds as it is.
export const GROUND_DRY = 0.5;
export const GROUND_WET = 0.7;
export const GROUND_FADE = 1 / 90;
export const GROUND_SPREAD = 0.1;
const SPREAD_FROM = 0.3;
const SPREAD_WETTER = 0.1;

// The water she makes (water.ts) feeds the ground round it: out to FEED_REACH cells from its edge, each cell's water is
// drawn up toward FED_WATER at its edge, falling to GROUND_DRY at the reach (so the fade stops all round it), at
// FEED_RATE of the gap a second; and its ground greens at up to WATER_GREENING a second, most at the water's edge. The
// open water itself grows no grass and never puddles or cracks. FED_WATER is in the flowers' comfortable band and
// under the puddle line, so the plants beside it grow and none drowns.
export const FEED_REACH = 5;
export const FED_WATER = 0.8;
export const FEED_RATE = 1 / 6;
export const WATER_GREENING = 1 / 60;
// The stream (water.ts) is green round it from the start: all green out to STREAM_GREEN_FULL cells from its edge, less
// so out to STREAM_GREEN, its grass lush.
export const STREAM_GREEN = 2.6;
const STREAM_GREEN_FULL = 1.6;

// What water and sun suit grass best, and how far either way they still help.
const WATER_IDEAL = 0.55;
const WATER_SPAN = 0.55;
const SUN_IDEAL = 0.6;
const SUN_SPAN = 0.6;

// A flower grows only while water and sun are both in its comfortable band.
export const FLOWER_WATER_BAND = [0.3, 0.8] as const;
export const FLOWER_SUN_BAND = [0.3, 0.85] as const;
// What grows (ADR-0038 D3, ADR-0039): no tap plants anything. Lush grass flowers by itself, and what a flower seeds is
// always a flower; long grass, shrubs and saplings that grow into trees lush green grows by itself too.
export const FLOWER = 0;
export const SHRUB = 1;
export const TREE = 2;
export const LONG_GRASS = 3;
export type PlantKind = typeof FLOWER | typeof SHRUB | typeof TREE | typeof LONG_GRASS;
export const PLANT_KINDS = [FLOWER, SHRUB, TREE, LONG_GRASS] as const;
// Seconds each kind takes in comfortable ground from its first sprout (0) to full size (1), through its middle stage
// at half grown: slowly, in sight, a flower in under half a minute, a tree in a minute and a half.
export const GROWTH_SECONDS = [25, 45, 90, 30] as const;
// How far round its root each kind spreads at full size, in cells: its footprint, where nothing else goes in. A
// sapling's is the tree it grows into, so nothing grows inside anything else. A shrub and a tree grow small (ADR-0038
// D3), and their footprints with them.
export const PLANT_SPREAD = [0.25, 0.36, 0.45, 0.2] as const;
// Lush green grows plants by itself (ADR-0038 D3; Mick, voice.note_98acf5cb8a95: "naturally plants start growing out of
// an area, when it starts ... getting enough lushness"): ground at LUSH_GROUND is lush (what grazes it leaves be), and
// once a cell has been lush for LUSH_AFTER seconds, something comes up there at GROW_RATE a second: long grass most
// often, else a small shrub, never within GROWN_SPACING cells of another of them nor SPROUT_SPACING of a flower (as a
// seed keeps from any plant), so the green is populated, not crowded, and still grows its bushes among its flowers.
// Lush for TREE_AFTER seconds, one in TREE_CHANCE of those times a full-grown shrub of the green's own within a cell
// upgrades instead, into a young tree, where it has the room: trees last and rarely. Never more than GROWN_MOST of
// long grass and shrubs at once, nor TREES_MOST trees. Drawn from a stream of the meadow's own.
export const LUSH_GROUND = 0.95;
export const LUSH_AFTER = 45;
export const TREE_AFTER = 240;
export const GROW_RATE = 1 / 600;
export const GROWN_SPACING = 2.5;
export const TREE_CHANCE = 0.15;
const LONG_GRASS_SHARE = 0.6;
export const GROWN_MOST = 60;
export const TREES_MOST = 12;
// Flowers open by themselves where the grass grows lush (ADR-0039; Mick, voice.note_b2eac94ffebe: "flowers should happen
// ... whenever the grass grows and that space becomes lush"): once a cell has been lush for LUSH_AFTER seconds and its
// grass stands at FLOWER_GRASS or more, a flower opens somewhere in it at FLOWER_RATE a second, never within
// FLOWER_SPACING cells of another flower, so a lush green comes into flower over a minute or two and draws the bees and
// butterflies (animals' bees.ts). They count among the wild flowers (WILD_MOST). Drawn from a stream of their own.
export const FLOWER_GRASS = 0.6;
export const FLOWER_RATE = 1 / 150;
export const FLOWER_SPACING = 1.8;
// Where her tap lands on something, the plant goes to the nearest free ground up to this far off, in cells, looking
// every ROOM_STEP outward.
export const ROOM_REACH = 4;
const ROOM_STEP = 0.2;

export const SEEDLING = 0;
export const BUD = 1;
export const BLOOM = 2;
export type FlowerStage = typeof SEEDLING | typeof BUD | typeof BLOOM;
const BUD_AT = 0.5;

// Rain wets a disc of cells this wide (radius, in cells): this much at its middle, half that at its edge.
export const RAIN_RADIUS = 2;
export const RAIN_WATER = 0.15;
// Sun dries a disc the same way, and warms it for a while: growth runs faster there while the water lasts.
export const SHINE_RADIUS = 2;
export const SHINE_DRY = 0.15;
export const WARM_SECONDS = 8;
// Her weather, chosen from the weather controls, is for the whole forest: a spell of rain or sun this long, wetting or
// drying every cell evenly by this much over the spell, and keeping all of it warm under the sun. Choosing it again
// keeps it going; one spell is a gentle shower, and only rain (or sun) kept up spell after spell floods (or parches)
// the forest, slowly enough to see coming and undo.
export type Weather = "clear" | "rain" | "sun";
export const SPELL_SECONDS = 8;
export const SPELL_WATER = 0.1;
const WARM_FLOWER_GROWTH = 2;
const WARM_GRASS_GROWTH = 1.5;
// Left alone, each cell's water soaks back toward its own resting level, slowly (a share of the gap per second): a
// puddle soaks away and dry ground draws water back in a few minutes.
export const WATER_SETTLE = 1 / 120;

// Water held above PUDDLE_ABOVE for PUDDLE_AFTER seconds makes a puddle, which stays until the water falls below
// PUDDLE_GONE: a puddle never flickers in and out at the edge. Cracked ground the same way, from below.
export const PUDDLE_ABOVE = 0.85;
export const PUDDLE_GONE = 0.75;
export const PUDDLE_AFTER = 4;
export const CRACK_BELOW = 0.15;
export const CRACK_GONE = 0.25;
export const CRACK_AFTER = 6;
// A seedling in a puddle droops, and any plant on cracked ground wilts: it loses health at HEALTH_LOSS a second, dying
// at none (about half a minute after the warning shows). Out of harm it regains health three times as fast.
export const HEALTH_LOSS = 1 / 30;
export const HEALTH_GAIN = 1 / 10;

// The glade: the middle of the meadow, GLADE_HALF cells either side of its middle, where she starts and the rabbits
// graze.
export const GLADE_HALF = 5;
// A bloom sets seed at SEED_RATE a second on its own, and up to 1 + POLLINATION_MOST times that as bees and butterflies
// visit it: the
// benefit saturates with its recent visits, 1 + b*V/(V + h) (Holland and DeAngelis), so the loop climbs then levels.
// A visit counts 1, fading at POLLEN_FADE a second.
export const SEED_RATE = 1 / 150;
export const POLLINATION_MOST = 3;
export const POLLINATION_HALF = 0.5;
export const POLLEN_FADE = 1 / 30;
// A set seed lands SPROUT_NEAR to SPROUT_FAR cells from its flower, and takes only on the land, on comfortable ground
// with no flower within SPROUT_SPACING.
export const SPROUT_NEAR = 0.8;
export const SPROUT_FAR = 2;
export const SPROUT_SPACING = 1.1;
// The forest greens itself (ADR-0032; Mick, voice.note_4b6c49323dac: "with enough water, the map should just green
// with flowers and stuff by itself"): a seed takes only on ground with at least SPREAD_WATER of water, wetter than a dry
// forest's middle and short of a puddle, which rain kept up, her ponds and rivers and the wet hollows give. Where one
// takes, it greens the ground in a disc SPROUT_GREEN cells round it, lush at its middle, so a dirt patch among her
// watered blooms greens as they spread into it. The room on wet ground holds the spread, and never more than WILD_MOST
// wild flowers stand at once, so the forest stays a forest and the pool keeps room for what she plants.
export const SPREAD_WATER = 0.6;
export const SPROUT_GREEN = 1.4;
export const WILD_MOST = 160;

// How much faster a bloom with this many recent visits sets seed.
export function pollinationBoost(visits: number): number {
  return 1 + (POLLINATION_MOST * visits) / (visits + POLLINATION_HALF);
}

// The glade of a meadow this many cells a side: a square of cells from min to max on both axes.
export function glade(size: number): { min: number; max: number } {
  const half = Math.min(GLADE_HALF, size / 2);
  return { min: size / 2 - half, max: size / 2 + half };
}

// A rabbit's burrow (rabbits.ts): a hole with its mound, this wide (radius, in cells). Low and soft, a rabbit goes into
// it, but nothing she plants or makes goes in it.
export const BURROW_RADIUS = 0.35;

// What water each of her holes was dug from, where not another hole.
const FROM_NONE = -1;
const FROM_STREAM = -2;
const FROM_POOL = -3;

// What is harming a plant, or last harmed it while it is still recovering.
export const HEALTHY = 0;
export const DROWNING = 1;
export const WILTING = 2;
export type Harm = typeof HEALTHY | typeof DROWNING | typeof WILTING;

// A thing's footprint: the disc round where it stands, in cells, that nothing else goes in. A solid one the animals go
// round too; a soft one (a fern) they pass through.
export interface Footprint {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly solid?: boolean;
}

export interface MeadowOptions {
  seed?: number;
  size?: number;
  maxFlowers?: number;
  // Whether lush green grows plants by itself (ADR-0038 D3): always in the game; a test of something else may turn it
  // off, so only the plants it sets stand.
  growing?: boolean;
  // Whether lush grass flowers by itself (ADR-0039): always in the game; a test of how flowers seed may turn it off, so
  // only the flowers it sets and their seeds stand.
  flowering?: boolean;
  // Whether the land's own water comes (ADR-0038 D5): the stream, and rain pooling in its hollows. Always in the game;
  // a test of something else may do without it, so only the water it makes stands.
  landWater?: boolean;
}

export interface Meadow {
  readonly size: number;
  // Per cell, row by row (cell = y * size + x), each 0..1.
  readonly ground: Float32Array;
  readonly grass: Float32Array;
  readonly water: Float32Array;
  readonly sun: Float32Array;
  // The level each cell's water soaks back toward when left alone.
  readonly restWater: Float32Array;
  // Seconds of sun's warmth left on each cell.
  readonly warmth: Float32Array;
  // 1 where the cell holds a puddle, or its ground is cracked dry.
  readonly puddle: Uint8Array;
  readonly cracked: Uint8Array;
  // 1 where the cell is open water; and the water each cell is fed toward by it (0 out of its reach).
  readonly open: Uint8Array;
  readonly fed: Float32Array;
  // The holes she dug, oldest first, wet or dry; and how full each is, 0 to 1 (water.ts).
  readonly holes: readonly WaterBody[];
  readonly holeWater: Float32Array;
  // The land's height at each cell (water.ts's heightAt), and its hollows (cells), where rain pools.
  readonly height: Float32Array;
  readonly hollows: readonly number[];
  // The stream flowing in from the land's edge, which never dries (undefined without the land's own water); and the
  // rain's pools, a disc of water a pooled cell.
  readonly stream: WaterBody | undefined;
  readonly pools: readonly WaterBody[];
  // All the water the forest holds: the stream, her holes that hold water and the rain's pools.
  readonly allWater: readonly WaterBody[];
  // Counts each change to the water the forest holds, so its drawing knows when to draw it again.
  readonly waterChanges: number;
  // Per flower, the first flowerCount of each.
  readonly flowerX: Float32Array;
  readonly flowerY: Float32Array;
  readonly flowerGrowth: Float32Array;
  // 1 is healthy; a plant at none has died and is gone from the pool (the last plant takes its index).
  readonly flowerHealth: Float32Array;
  // Each flower's recent bee visits, fading, and its progress toward setting its next seed (0..1).
  readonly flowerPollen: Float32Array;
  readonly flowerSeed: Float32Array;
  // 1 for a plant sown with plant(), 0 for one sprouted from another's seed or grown by the green itself.
  readonly flowerSown: Uint8Array;
  // What each plant is: FLOWER, SHRUB, TREE or LONG_GRASS.
  readonly flowerKind: Uint8Array;
  readonly flowerCount: number;
  // Where flowers spread: cells from min to max on both axes.
  readonly glade: { min: number; max: number };
  readonly ticks: number;
  tick(): void;
  // Starts over: a fresh meadow from this seed, as createMeadow makes one, with nothing she planted left.
  reset(seed: number): void;
  // What a cell's water and sun let its grass grow to.
  capacity(cell: number): number;
  // Eats grass from the cell at (x, y), never below the floor, and browns its ground by as much as it ate.
  graze(x: number, y: number, amount: number): void;
  // Greens the ground in a disc round (x, y), where she tapped, and plants nothing.
  green(x: number, y: number): void;
  // How many times she has greened since the meadow started (the green it starts with not among them).
  readonly greened: number;
  // Seconds each cell has been lush, toward what it grows by itself.
  readonly lushFor: Float32Array;
  // Digs a very small hole in the cell she tapped (water.ts), run from the water beside it if any; whether it did (not
  // in the water or on a hole, never under anything planted, a still thing or a burrow, and no more than HOLES_MOST).
  digHole(x: number, y: number): boolean;
  // The forest's still things (its trees, rocks, logs, ferns and bushes), each with its footprint, for what she plants
  // and makes to keep clear of; kept through a start-over.
  standStill(things: readonly Footprint[]): void;
  readonly still: readonly Footprint[];
  // The burrows the rabbits dug, oldest first: each stays until a start-over.
  readonly burrows: readonly Footprint[];
  // Digs a burrow at (x, y) if its footprint is free; whether it did.
  dig(x: number, y: number): boolean;
  // Counts each change to where things stand (a plant in or gone, a hole dug, the still things set, a start-over), so
  // what is worked out from them (the animals' ways round) knows when to work it out again.
  readonly changes: number;
  // Tells the meadow of something else on the ground (the rabbits): whether a footprint this wide at (x, y) would come
  // up round one of them where it stands or is about to hop. The green grows nothing solid by itself where it would.
  walkedBy(occupied: (x: number, y: number, radius: number) => boolean): void;
  // Whether a footprint this wide at (x, y) is free: on the meadow, out of the water and her holes and clear of every
  // other footprint.
  fits(x: number, y: number, radius: number): boolean;
  // The nearest free ground to (x, y) for a footprint this wide, up to ROOM_REACH off; undefined with none.
  room(x: number, y: number, radius: number): { x: number; y: number } | undefined;
  // The nearest point of the water's edge to (x, y), and how far it is; undefined with no water.
  nearestWater(x: number, y: number): { x: number; y: number; distance: number } | undefined;
  // For tests and the harnesses only, never her play (no tap plants anything, ADR-0039): sows a seedling at (x, y) in
  // cell units, a flower unless another kind is given: there if its footprint is free, else on the nearest free ground;
  // its index, or -1 if off the meadow, with no room near or the pool full.
  plant(x: number, y: number, kind?: PlantKind): number;
  // For the performance harness only, never her play: a wild plant of this kind just at (x, y), packed closer than
  // footprints allow, to measure the frame rate at a crowd. Its index, or -1 if off the meadow or the pool is full.
  crowdIn(x: number, y: number, kind: PlantKind): number;
  stage(flower: number): FlowerStage;
  // What is harming the flower, or last harmed it while it recovers; HEALTHY at full health.
  harm(flower: number): Harm;
  // A bee visits the flower.
  pollinate(flower: number): void;
  // The forest's weather now, and her choice of it: a spell of rain or sun over the whole forest.
  readonly weather: Weather;
  startWeather(weather: Exclude<Weather, "clear">): void;
  // Rain falls on a disc around (x, y), filling her holes there; sun shines on one, drying and warming it.
  rain(x: number, y: number): void;
  shine(x: number, y: number): void;
  flowersNear(x: number, y: number, radius: number, found: (flower: number) => void): void;
}

export function createMeadow({ seed = 1, size = MEADOW_SIZE, maxFlowers = 256, growing = true, flowering = true, landWater = true }: MeadowOptions = {}): Meadow {
  const cells = size * size;
  const ground = new Float32Array(cells);
  const grass = new Float32Array(cells);
  const water = new Float32Array(cells);
  const sun = new Float32Array(cells);
  const restWater = new Float32Array(cells);
  const warmth = new Float32Array(cells);
  const puddle = new Uint8Array(cells);
  const cracked = new Uint8Array(cells);
  // How long each cell's water has been held past the puddle or crack line, in seconds.
  const wetFor = new Float32Array(cells);
  const dryFor = new Float32Array(cells);
  const open = new Uint8Array(cells);
  const fed = new Float32Array(cells);
  // Her holes, and for each the water it was dug from: another hole's index, or FROM_STREAM, FROM_POOL or FROM_NONE.
  const holes: WaterBody[] = [];
  const holeFrom = new Int8Array(HOLES_MOST);
  const holeWater = new Float32Array(HOLES_MOST);
  const holeWet = new Uint8Array(HOLES_MOST);
  // The land is the same in every game, so its heights (until she digs), hollows and stream are set once.
  const height = new Float32Array(cells);
  levelLand();
  const hollows = landWater ? hollowsOf(height, size) : [];
  const stream = landWater ? streamIn(size) : undefined;
  // How many cells of water each hollow holds, and how many its pool covers as last laid out.
  const poolHeld = new Float32Array(hollows.length);
  const poolShown = new Uint8Array(hollows.length);
  let pools: WaterBody[] = [];
  let allWater: readonly WaterBody[] = [];
  let wetHoles: WaterBody[] = [];
  let waterChanges = 0;
  let still: readonly Footprint[] = [];
  const burrows: Footprint[] = [];
  let changes = 0;
  const walkers: ((x: number, y: number, radius: number) => boolean)[] = [];
  const walkedOn = (x: number, y: number, radius: number): boolean => walkers.some((occupied) => occupied(x, y, radius));
  const lushFor = new Float32Array(cells);
  const before = new Float32Array(cells);
  const flowerX = new Float32Array(maxFlowers);
  const flowerY = new Float32Array(maxFlowers);
  const flowerGrowth = new Float32Array(maxFlowers);
  const flowerHealth = new Float32Array(maxFlowers);
  const flowerHarm = new Uint8Array(maxFlowers);
  const flowerPollen = new Float32Array(maxFlowers);
  const flowerSeed = new Float32Array(maxFlowers);
  const flowerSown = new Uint8Array(maxFlowers);
  const flowerKind = new Uint8Array(maxFlowers);
  const bounds = glade(size);
  const dirt = dirtCells(size);
  const flowers = createSpatialGrid(size, maxFlowers);
  let flowerCount = 0;
  // The wild flowers (sprouted, not sown by her) and the plants the green grew itself, as last counted; and the tries
  // at growing something owed to the green, a fraction of one carried from tick to tick.
  let wild = 0;
  let grown = 0;
  let trees = 0;
  let tries = 0;
  let blossoms = 0;
  let ticks = 0;
  let greened = 0;
  let weather: Weather = "clear";
  let spellLeft = 0;

  let random = mulberry32(seed);
  // What the green grows by itself is drawn from a stream of its own, so it never shifts where the meadow's seed falls.
  let grow = mulberry32(seed ^ 0x9e3779b9);
  // And where flowers open, from another.
  let blossom = mulberry32(seed ^ 0x85ebca6b);
  reset(seed);

  // A fresh meadow is patchy: soft waves of wetter and drier, sunnier and shadier ground, the grass part-grown in
  // each, all drawn from the seed, its ground mostly dirt, green in a few of its wetter hollows but brown in the dirt
  // patches. Nothing grows in it yet: no plant, no warmth, no puddle or cracked ground.
  function reset(fresh: number): void {
    random = mulberry32(fresh);
    grow = mulberry32(fresh ^ 0x9e3779b9);
    blossom = mulberry32(fresh ^ 0x85ebca6b);
    const waves = Array.from({ length: 9 }, () => random() * Math.PI * 2);
    const wave = (x: number, y: number, a: number, b: number, c: number): number =>
      (Math.sin(x * 0.31 + waves[a]!) + Math.sin(y * 0.27 + waves[b]!) + Math.sin((x - y) * 0.19 + waves[c]!)) / 3;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const cell = y * size + x;
        const wet = wave(x, y, 0, 1, 2);
        const green = Math.min(1 - (1 - DIRT_GROUND) * dirt[cell]!, smooth((wet - GREEN_START) / 0.15));
        ground[cell] = DIRT_GROUND + (1 - DIRT_GROUND) * green;
        water[cell] = 0.5 + 0.25 * wet + (random() - 0.5) * 0.04;
        restWater[cell] = water[cell]!;
        sun[cell] = 0.6 + 0.2 * wave(x, y, 3, 4, 5) + (random() - 0.5) * 0.04;
        const grown = 0.65 + 0.35 * wave(x, y, 6, 7, 8) + (random() - 0.5) * 0.1;
        grass[cell] = Math.max(GRASS_FLOOR, capacity(cell) * Math.min(1, grown));
      }
    }
    // And green where she starts, in the middle: one greening's worth, to begin from; and round the stream.
    green(size / 2, size / 2);
    for (let cell = 0; stream !== undefined && cell < cells; cell += 1) {
      const away = waterDistance([stream], (cell % size) + 0.5, Math.floor(cell / size) + 0.5);
      if (away >= STREAM_GREEN) continue;
      ground[cell] = Math.max(ground[cell]!, Math.min(1, (STREAM_GREEN - away) / (STREAM_GREEN - STREAM_GREEN_FULL)));
      grass[cell] = Math.max(grass[cell]!, capacity(cell));
    }
    for (const column of [warmth, puddle, cracked, wetFor, dryFor, open, fed, lushFor, poolHeld, poolShown, holeWater, holeWet]) column.fill(0);
    tries = 0;
    blossoms = 0;
    holes.length = 0;
    wetHoles = [];
    levelLand();
    pools = [];
    rewater();
    burrows.length = 0;
    flowerCount = 0;
    ticks = 0;
    greened = 0;
    weather = "clear";
    spellLeft = 0;
    flowers.rebuild(0, flowerX, flowerY);
    changes += 1;
  }

  function levelLand(): void {
    for (let cell = 0; cell < cells; cell += 1) height[cell] = heightAt((cell % size) + 0.5 - size / 2, Math.floor(cell / size) + 0.5 - size / 2);
  }

  function green(x: number, y: number): void {
    disc(x, y, GREEN_RADIUS, (cell, share) => {
      const away = (1 - share) * 2 * GREEN_RADIUS;
      ground[cell] = Math.max(ground[cell]!, Math.min(1, (GREEN_RADIUS - away) / (GREEN_RADIUS - GREEN_FULL)));
      grass[cell] = Math.max(grass[cell]!, capacity(cell));
    });
  }

  function fits(x: number, y: number, radius: number): boolean {
    if (x - radius < 0 || y - radius < 0 || x + radius > size || y + radius > size) return false;
    if (waterDistance(allWater, x, y) < radius || waterDistance(holes, x, y) < radius) return false;
    for (const thing of still) if (Math.hypot(thing.x - x, thing.y - y) < thing.radius + radius) return false;
    for (const burrow of burrows) if (Math.hypot(burrow.x - x, burrow.y - y) < burrow.radius + radius) return false;
    let free = true;
    flowers.query(x, y, radius + PLANT_SPREAD[TREE], (flower) => {
      if (Math.hypot(flowerX[flower]! - x, flowerY[flower]! - y) < radius + PLANT_SPREAD[flowerKind[flower] as PlantKind]) free = false;
    });
    return free;
  }

  // Rings outward from (x, y), nearest first, each point round a ring in turn: the first that fits.
  function room(x: number, y: number, radius: number): { x: number; y: number } | undefined {
    if (fits(x, y, radius)) return { x, y };
    for (let away = ROOM_STEP; away <= ROOM_REACH + 1e-9; away += ROOM_STEP) {
      const around = Math.ceil((2 * Math.PI * away) / ROOM_STEP);
      for (let k = 0; k < around; k += 1) {
        const turn = (k / around) * 2 * Math.PI;
        const [px, py] = [x + Math.cos(turn) * away, y + Math.sin(turn) * away];
        if (fits(px, py, radius)) return { x: px, y: py };
      }
    }
    return undefined;
  }

  function capacity(cell: number): number {
    if (open[cell] === 1) return GRASS_FLOOR;
    return GRASS_FLOOR + (GRASS_MOST - GRASS_FLOOR) * Math.min(1, ground[cell]! / BROWNING) * suits(water[cell]!, WATER_IDEAL, WATER_SPAN) * suits(sun[cell]!, SUN_IDEAL, SUN_SPAN);
  }


  function cellAt(x: number, y: number): number {
    return Math.floor(y) * size + Math.floor(x);
  }

  function tick(): void {
    const raining = weather === "rain" ? (SPELL_WATER / SPELL_SECONDS) * TICK_SECONDS : 0;
    const drying = weather === "sun" ? (SPELL_WATER / SPELL_SECONDS) * TICK_SECONDS : 0;
    before.set(ground);
    fillPools();
    fillHoles();
    for (let cell = 0; cell < cells; cell += 1) {
      if (weather === "rain") water[cell] = Math.min(1, water[cell]! + raining);
      else if (weather === "sun") {
        water[cell] = Math.max(0, water[cell]! - drying);
        warmth[cell] = WARM_SECONDS;
      }
      if (open[cell] === 1) {
        [water[cell], ground[cell], grass[cell], puddle[cell], cracked[cell], wetFor[cell], dryFor[cell], lushFor[cell]] = [FED_WATER, 1, GRASS_FLOOR, 0, 0, 0, 0, 0];
        continue;
      }
      const feeding = fed[cell]!;
      if (feeding > 0) {
        if (water[cell]! < feeding) water[cell] = water[cell]! + (feeding - water[cell]!) * FEED_RATE * TICK_SECONDS;
        ground[cell] = Math.min(1, ground[cell]! + WATER_GREENING * ((feeding - GROUND_DRY) / (FED_WATER - GROUND_DRY)) * TICK_SECONDS);
      }
      const wet = water[cell]!;
      water[cell] = wet + (restWater[cell]! - wet) * WATER_SETTLE * TICK_SECONDS;
      wetFor[cell] = wet > PUDDLE_ABOVE ? wetFor[cell]! + TICK_SECONDS : 0;
      dryFor[cell] = wet < CRACK_BELOW ? dryFor[cell]! + TICK_SECONDS : 0;
      if (wet < GROUND_DRY) ground[cell] = Math.max(0, ground[cell]! - GROUND_FADE * (GROUND_DRY - wet) * TICK_SECONDS);
      else if (wet > GROUND_WET && ground[cell]! < 1) {
        const near = (greenFrom(cell, -1, 0) + greenFrom(cell, 1, 0) + greenFrom(cell, 0, -1) + greenFrom(cell, 0, 1)) / 4;
        const wetness = Math.min(1, (wet - GROUND_WET) / SPREAD_WETTER);
        ground[cell] = Math.min(1, ground[cell]! + GROUND_SPREAD * wetness * near * (1 - ground[cell]!) * TICK_SECONDS);
      }
      if (wetFor[cell]! >= PUDDLE_AFTER) puddle[cell] = 1;
      else if (wet < PUDDLE_GONE) puddle[cell] = 0;
      if (dryFor[cell]! >= CRACK_AFTER) cracked[cell] = 1;
      else if (wet > CRACK_GONE) cracked[cell] = 0;

      const warm = warmth[cell]! > 0;
      if (warm) warmth[cell] = Math.max(0, warmth[cell]! - TICK_SECONDS);
      const held = capacity(cell);
      const now = grass[cell]!;
      const rate = GRASS_GROWTH * (warm ? WARM_GRASS_GROWTH : 1);
      const next = now < held ? now + rate * TICK_SECONDS * now * (1 - now / held) : now - GRASS_DIEBACK * TICK_SECONDS * (now - held);
      grass[cell] = Math.max(GRASS_FLOOR, next);
      lushFor[cell] = ground[cell]! >= LUSH_GROUND ? lushFor[cell]! + TICK_SECONDS : 0;
    }
    for (let flower = 0; flower < flowerCount; flower += 1) {
      const cell = cellAt(flowerX[flower]!, flowerY[flower]!);
      if (within(water[cell]!, FLOWER_WATER_BAND) && within(sun[cell]!, FLOWER_SUN_BAND)) {
        const boost = warmth[cell]! > 0 ? WARM_FLOWER_GROWTH : 1;
        flowerGrowth[flower] = Math.min(1, flowerGrowth[flower]! + (boost * TICK_SECONDS) / GROWTH_SECONDS[flowerKind[flower] as PlantKind]);
      }
      const harmed = cracked[cell] === 1 ? WILTING : puddle[cell] === 1 && stage(flower) === SEEDLING ? DROWNING : HEALTHY;
      if (harmed !== HEALTHY) {
        flowerHarm[flower] = harmed;
        flowerHealth[flower] = Math.max(0, flowerHealth[flower]! - HEALTH_LOSS * TICK_SECONDS);
      } else if (flowerHealth[flower]! < 1) {
        flowerHealth[flower] = Math.min(1, flowerHealth[flower]! + HEALTH_GAIN * TICK_SECONDS);
        if (flowerHealth[flower] === 1) flowerHarm[flower] = HEALTHY;
      }
      flowerPollen[flower] = flowerPollen[flower]! * (1 - POLLEN_FADE * TICK_SECONDS);
    }
    // Healthy blooms set seed, faster for their visits, and each set seed tries to sprout nearby.
    const blooms = flowerCount;
    [wild, grown, trees] = [0, 0, 0];
    for (let flower = 0; flower < blooms; flower += 1) {
      if (flowerSown[flower] === 1) continue;
      if (flowerKind[flower] === FLOWER) wild += 1;
      else if (flowerKind[flower] === TREE) trees += 1;
      else grown += 1;
    }
    for (let flower = 0; flower < blooms; flower += 1) {
      if (flowerKind[flower] !== FLOWER || stage(flower) !== BLOOM || harmed(flower)) continue;
      flowerSeed[flower] = flowerSeed[flower]! + SEED_RATE * pollinationBoost(flowerPollen[flower]!) * TICK_SECONDS;
      if (flowerSeed[flower]! < 1) continue;
      flowerSeed[flower] = flowerSeed[flower]! - 1;
      const turn = random() * Math.PI * 2;
      const away = SPROUT_NEAR + random() * (SPROUT_FAR - SPROUT_NEAR);
      sprout(flowerX[flower]! + Math.cos(turn) * away, flowerY[flower]! + Math.sin(turn) * away);
    }
    // The lush green grows something by itself, now and then.
    if (growing) for (tries += cells * GROW_RATE * TICK_SECONDS; tries >= 1; tries -= 1) growAt(Math.floor(grow() * cells));
    // And the lush grass flowers.
    if (flowering) for (blossoms += cells * FLOWER_RATE * TICK_SECONDS; blossoms >= 1; blossoms -= 1) blossomAt(Math.floor(blossom() * cells));
    // The dead are gone: the last flower takes each one's place, so the pool stays packed.
    let removed = false;
    for (let flower = flowerCount - 1; flower >= 0; flower -= 1) {
      if (flowerHealth[flower]! > 0) continue;
      flowerCount -= 1;
      for (const column of [flowerX, flowerY, flowerGrowth, flowerHealth, flowerHarm, flowerPollen, flowerSeed, flowerSown, flowerKind]) column[flower] = column[flowerCount]!;
      removed = true;
    }
    if (removed) {
      flowers.rebuild(flowerCount, flowerX, flowerY);
      changes += 1;
    }
    if (weather !== "clear") {
      spellLeft -= TICK_SECONDS;
      if (spellLeft <= 1e-9) weather = "clear";
    }
    ticks += 1;
  }

  // Adds to every cell within the radius of (x, y), by its distance from there: all of `amount` at the middle, half
  // at the edge.
  function disc(x: number, y: number, radius: number, apply: (cell: number, amount: number) => void): void {
    for (let j = Math.max(0, Math.floor(y - radius)); j <= Math.min(size - 1, Math.floor(y + radius)); j += 1) {
      for (let i = Math.max(0, Math.floor(x - radius)); i <= Math.min(size - 1, Math.floor(x + radius)); i += 1) {
        const distance = Math.hypot(i + 0.5 - x, j + 0.5 - y);
        if (distance <= radius) apply(j * size + i, 1 - (0.5 * distance) / radius);
      }
    }
  }

  // How green the ground at a step from the cell was before this tick, past SPREAD_FROM, 0 to 1: what it spreads from.
  function greenFrom(cell: number, dx: number, dy: number): number {
    const [x, y] = [(cell % size) + dx, Math.floor(cell / size) + dy];
    if (x < 0 || y < 0 || x >= size || y >= size) return 0;
    return Math.max(0, (before[y * size + x]! - SPREAD_FROM) / (1 - SPREAD_FROM));
  }

  // On a cell lush long enough, something comes up somewhere in it, if there is room: long grass or a shrub; or after
  // much longer, rarely, a shrub there grows up into a tree.
  function growAt(cell: number): void {
    const [lush, dice, where, there] = [lushFor[cell]!, grow(), grow(), grow()];
    if (lush < LUSH_AFTER) return;
    const [x, y] = [(cell % size) + 0.2 + where * 0.6, Math.floor(cell / size) + 0.2 + there * 0.6];
    if (lush >= TREE_AFTER && dice < TREE_CHANCE) {
      if (trees < TREES_MOST) upgrade((cell % size) + 0.5, Math.floor(cell / size) + 0.5);
      return;
    }
    if (grown >= GROWN_MOST || Math.abs(x - size / 2) > DIRT_HALF || Math.abs(y - size / 2) > DIRT_HALF) return;
    const kind = (dice - TREE_CHANCE) / (1 - TREE_CHANCE) < LONG_GRASS_SHARE ? LONG_GRASS : SHRUB;
    let crowded = false;
    flowers.query(x, y, GROWN_SPACING, (plant) => {
      if (flowerKind[plant] !== FLOWER || Math.hypot(flowerX[plant]! - x, flowerY[plant]! - y) < SPROUT_SPACING) crowded = true;
    });
    if (crowded || !fits(x, y, PLANT_SPREAD[kind]) || (kind === SHRUB && walkedOn(x, y, PLANT_SPREAD[kind])) || add(x, y, 0, kind) < 0) return;
    grown += 1;
  }

  // On a cell whose grass has grown lush, a flower opens somewhere in it, if there is room.
  function blossomAt(cell: number): void {
    const [where, there] = [blossom(), blossom()];
    if (lushFor[cell]! < LUSH_AFTER || grass[cell]! < FLOWER_GRASS || wild >= WILD_MOST) return;
    const [x, y] = [(cell % size) + 0.2 + where * 0.6, Math.floor(cell / size) + 0.2 + there * 0.6];
    if (Math.abs(x - size / 2) > DIRT_HALF || Math.abs(y - size / 2) > DIRT_HALF) return;
    let crowded = false;
    flowers.query(x, y, FLOWER_SPACING, (plant) => {
      if (flowerKind[plant] === FLOWER) crowded = true;
    });
    if (crowded || !fits(x, y, PLANT_SPREAD[FLOWER]) || add(x, y, 0, FLOWER) < 0) return;
    wild += 1;
  }

  // A full-grown shrub of the green's own within a cell of (x, y) grows up into a young tree, if a tree has the room.
  function upgrade(x: number, y: number): void {
    let shrub = -1;
    flowers.query(x, y, 1, (plant) => {
      if (flowerKind[plant] === SHRUB && flowerSown[plant] === 0 && flowerGrowth[plant] === 1) shrub = plant;
    });
    if (shrub < 0) return;
    const [sx, sy] = [flowerX[shrub]!, flowerY[shrub]!];
    let room = true;
    flowers.query(sx, sy, PLANT_SPREAD[TREE] * 2, (plant) => {
      if (plant !== shrub && Math.hypot(flowerX[plant]! - sx, flowerY[plant]! - sy) < PLANT_SPREAD[TREE] + PLANT_SPREAD[flowerKind[plant] as PlantKind]) room = false;
    });
    if (!room || walkedOn(sx, sy, PLANT_SPREAD[TREE])) return;
    flowerKind[shrub] = TREE;
    flowerGrowth[shrub] = BUD_AT;
    [trees, grown] = [trees + 1, grown - 1];
    changes += 1;
  }

  function harmed(flower: number): boolean {
    return flowerHarm[flower] !== HEALTHY;
  }

  // A seed takes at (x, y) only on the land, on comfortable, free green ground with enough water, and greens the ground
  // round it.
  function sprout(x: number, y: number): void {
    if (wild >= WILD_MOST || Math.abs(x - size / 2) > DIRT_HALF || Math.abs(y - size / 2) > DIRT_HALF || !onMeadow(x, y)) return;
    const cell = cellAt(x, y);
    if (ground[cell]! < GREEN_GROUND || water[cell]! < SPREAD_WATER || !within(water[cell]!, FLOWER_WATER_BAND) || !within(sun[cell]!, FLOWER_SUN_BAND) || puddle[cell] === 1 || cracked[cell] === 1 || open[cell] === 1) return;
    let crowded = false;
    flowers.query(x, y, SPROUT_SPACING, () => (crowded = true));
    if (crowded || !fits(x, y, PLANT_SPREAD[FLOWER]) || add(x, y, 0, FLOWER) < 0) return;
    wild += 1;
    disc(x, y, SPROUT_GREEN, (near, share) => {
      if (open[near] === 1) return;
      ground[near] = Math.max(ground[near]!, Math.min(1, 2 * share - 0.2));
    });
  }

  function plant(x: number, y: number, kind: PlantKind = FLOWER): number {
    if (!onMeadow(x, y)) return -1;
    const spot = room(x, y, PLANT_SPREAD[kind]);
    if (spot === undefined) return -1;
    return add(spot.x, spot.y, 1, kind);
  }

  function add(x: number, y: number, sown: number, kind: PlantKind): number {
    if (!onMeadow(x, y) || flowerCount === maxFlowers || open[cellAt(x, y)] === 1) return -1;
    const flower = flowerCount;
    flowerX[flower] = x;
    flowerY[flower] = y;
    flowerGrowth[flower] = 0;
    flowerHealth[flower] = 1;
    flowerHarm[flower] = HEALTHY;
    flowerPollen[flower] = 0;
    flowerSeed[flower] = 0;
    flowerSown[flower] = sown;
    flowerKind[flower] = kind;
    flowerCount += 1;
    flowers.rebuild(flowerCount, flowerX, flowerY);
    changes += 1;
    return flower;
  }

  // Her hole in the cell at (x, y): from the water whose edge is within HOLE_JOIN of her tap, if any (the stream, a
  // pool or another hole, wet or dry), clear of every footprint (each plant's as it will be full grown).
  function digHole(x: number, y: number): boolean {
    if (!onMeadow(x, y) || holes.length >= HOLES_MOST) return false;
    const [cx, cy] = [Math.floor(x) + 0.5, Math.floor(y) + 0.5];
    if (waterDistance(allWater, cx, cy) <= 0 || waterDistance(holes, cx, cy) <= 0) return false;
    const bodies = [...(stream === undefined ? [] : [stream]), ...pools, ...holes];
    const shore = nearestShore(bodies, cx, cy);
    const joins = shore !== undefined && shore.distance <= HOLE_JOIN ? shore.body : -1;
    let body = hole(cx, cy, joins < 0 ? undefined : bodies[joins]);
    const streams = stream === undefined ? 0 : 1;
    let from = joins < 0 ? FROM_NONE : joins < streams ? FROM_STREAM : joins < streams + pools.length ? FROM_POOL : joins - streams - pools.length;
    // Where the run from the water is blocked, the hole alone, if that is clear.
    if (!clear(body) && joins >= 0) [body, from] = [hole(cx, cy), FROM_NONE];
    if (!clear(body)) return false;
    holeFrom[holes.length] = from;
    holeWater[holes.length] = 0;
    holes.push(body);
    height[cellAt(cx, cy)] = height[cellAt(cx, cy)]! - HOLE_DEPTH;
    changes += 1;
    fillHoles(true);
    return true;
  }

  // Whether a hole keeps clear of every footprint: what stands there, the burrows and each plant as it will be full
  // grown.
  function clear(body: WaterBody): boolean {
    for (const thing of [...still, ...burrows]) if (waterDistance([body], thing.x, thing.y) < thing.radius) return false;
    for (let flower = 0; flower < flowerCount; flower += 1) {
      if (waterDistance([body], flowerX[flower]!, flowerY[flower]!) < PLANT_SPREAD[flowerKind[flower] as PlantKind]) return false;
    }
    return true;
  }

  // Rain fills her holes and with no rain they dry, very slowly; a hole dug from the stream, or from a pool that is
  // still there, is full, and holes dug from one another share their water. Where a hole comes to hold water or loses
  // it, the water is laid out again.
  // With `dug`, no time has passed: only lays the water out again.
  function fillHoles(dug = false): void {
    if (holes.length === 0) return;
    const filling = weather === "rain" && !dug ? HOLE_FILL * TICK_SECONDS : 0;
    const drying = weather === "rain" || dug ? 0 : HOLE_DRY * (weather === "sun" ? SUN_DRYING : 1) * TICK_SECONDS;
    for (let k = 0; k < holes.length; k += 1) {
      const from = holeFrom[k]!;
      const [sx, sy] = [holes[k]!.points[0]!, holes[k]!.points[1]!];
      const fed = from === FROM_STREAM || (from === FROM_POOL && waterDistance(pools, sx, sy) <= 0);
      holeWater[k] = fed ? 1 : Math.min(1, Math.max(0, holeWater[k]! + filling - drying));
    }
    for (let changed = true, pass = 0; changed && pass < holes.length; pass += 1) {
      changed = false;
      for (let k = 0; k < holes.length; k += 1) {
        const from = holeFrom[k]!;
        if (from < 0 || holeWater[from] === holeWater[k]) continue;
        holeWater[k] = holeWater[from] = Math.max(holeWater[k]!, holeWater[from]!);
        changed = true;
      }
    }
    let moved = dug;
    for (let k = 0; k < holes.length; k += 1) {
      const wet = holeWater[k]! > HOLE_WET ? 1 : 0;
      if (wet !== holeWet[k]) [holeWet[k], moved] = [wet, true];
    }
    if (!moved) return;
    wetHoles = holes.filter((_, k) => holeWet[k] === 1);
    rewater();
  }

  // Rain fills each hollow's pool, and with no rain it dries, very slowly; where a pool comes to cover more or fewer
  // cells, the pools are laid out again.
  function fillPools(): void {
    let moved = false;
    for (let hollow = 0; hollow < hollows.length; hollow += 1) {
      const held = poolHeld[hollow]!;
      if (weather === "rain") poolHeld[hollow] = Math.min(POOL_MOST, held + POOL_FILL * TICK_SECONDS);
      else if (held > 0) poolHeld[hollow] = Math.max(0, held - POOL_DRY * (weather === "sun" ? SUN_DRYING : 1) * TICK_SECONDS);
      const shown = Math.round(poolHeld[hollow]!);
      if (shown !== poolShown[hollow]) [poolShown[hollow], moved] = [shown, true];
    }
    if (!moved) return;
    // Each pool keeps to the land, out of the stream and her water, and clear of every footprint: what stands there,
    // the burrows and each plant as it will be full grown.
    const fixed = stream === undefined ? holes : [stream, ...holes];
    const half = size / 2;
    const free = (cell: number): boolean => {
      const [x, y] = [(cell % size) + 0.5, Math.floor(cell / size) + 0.5];
      if (Math.abs(x - half) > DIRT_HALF || Math.abs(y - half) > DIRT_HALF || waterDistance(fixed, x, y) <= 0) return false;
      for (const thing of [...still, ...burrows]) if (Math.hypot(thing.x - x, thing.y - y) < POOL_CELL + thing.radius) return false;
      let clear = true;
      flowers.query(x, y, POOL_CELL + PLANT_SPREAD[TREE], (plant) => {
        if (Math.hypot(flowerX[plant]! - x, flowerY[plant]! - y) < POOL_CELL + PLANT_SPREAD[flowerKind[plant] as PlantKind]) clear = false;
      });
      return clear;
    };
    pools = hollows.flatMap((hollow, k) =>
      poolCells(height, size, hollow, poolShown[k]!, free).map((cell) => ({ points: [(cell % size) + 0.5, Math.floor(cell / size) + 0.5], radius: POOL_CELL })),
    );
    rewater();
  }

  // Works out again which cells are open water and how the ground round the water is fed, from all of it.
  function rewater(): void {
    allWater = stream === undefined ? [...wetHoles, ...pools] : [stream, ...wetHoles, ...pools];
    open.fill(0);
    fed.fill(0);
    for (const body of allWater) soak(body);
    waterChanges += 1;
    changes += 1;
  }

  // The cells a body of water covers open, and the ground round it is fed: worked out over the water's reach alone.
  function soak(body: WaterBody): void {
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k + 1 < body.points.length; k += 2) {
      [minX, maxX] = [Math.min(minX, body.points[k]!), Math.max(maxX, body.points[k]!)];
      [minY, maxY] = [Math.min(minY, body.points[k + 1]!), Math.max(maxY, body.points[k + 1]!)];
    }
    const reach = body.radius + FEED_REACH;
    for (let j = Math.max(0, Math.floor(minY - reach)); j <= Math.min(size - 1, Math.floor(maxY + reach)); j += 1) {
      for (let i = Math.max(0, Math.floor(minX - reach)); i <= Math.min(size - 1, Math.floor(maxX + reach)); i += 1) {
        const cell = j * size + i;
        const away = waterDistance([body], i + 0.5, j + 0.5);
        if (away <= 0) {
          open[cell] = 1;
          grass[cell] = GRASS_FLOOR;
        }
        if (away < FEED_REACH) fed[cell] = Math.max(fed[cell]!, FED_WATER - (FED_WATER - GROUND_DRY) * (Math.max(0, away) / FEED_REACH));
      }
    }
  }

  function stage(flower: number): FlowerStage {
    const growth = flowerGrowth[flower]!;
    return growth >= 1 ? BLOOM : growth >= BUD_AT ? BUD : SEEDLING;
  }

  return {
    size,
    ground,
    grass,
    water,
    sun,
    restWater,
    warmth,
    puddle,
    cracked,
    open,
    fed,
    holes,
    holeWater,
    height,
    hollows,
    stream,
    get pools() {
      return pools;
    },
    get allWater() {
      return allWater;
    },
    get waterChanges() {
      return waterChanges;
    },
    flowerX,
    flowerY,
    flowerGrowth,
    flowerHealth,
    flowerPollen,
    flowerSeed,
    flowerSown,
    flowerKind,
    glade: bounds,
    get flowerCount() {
      return flowerCount;
    },
    get ticks() {
      return ticks;
    },
    get weather() {
      return weather;
    },
    get still() {
      return still;
    },
    burrows,
    dig(x, y) {
      if (!fits(x, y, BURROW_RADIUS)) return false;
      burrows.push({ x, y, radius: BURROW_RADIUS, solid: false });
      changes += 1;
      return true;
    },
    get changes() {
      return changes;
    },
    fits,
    room,
    startWeather(chosen) {
      weather = chosen;
      spellLeft = SPELL_SECONDS;
    },
    tick,
    reset,
    capacity,
    graze(x, y, amount) {
      if (!onMeadow(x, y)) return;
      const cell = cellAt(x, y);
      const eaten = Math.min(amount, grass[cell]! - GRASS_FLOOR);
      if (eaten <= 0) return;
      grass[cell] = grass[cell]! - eaten;
      ground[cell] = Math.max(0, ground[cell]! - eaten * GRAZED_BROWNS);
    },
    green(x, y) {
      green(x, y);
      greened += 1;
    },
    get greened() {
      return greened;
    },
    digHole,
    walkedBy(occupied) {
      walkers.push(occupied);
    },
    standStill(things) {
      still = [...things];
      changes += 1;
    },
    nearestWater(x, y) {
      const shore = nearestShore(allWater, x, y);
      return shore === undefined ? undefined : { x: shore.x, y: shore.y, distance: shore.distance };
    },
    plant: (x, y, kind) => plant(x, y, kind),
    lushFor,
    crowdIn: (x, y, kind) => add(x, y, 0, kind),
    stage,
    harm: (flower) => flowerHarm[flower] as Harm,
    pollinate(flower) {
      if (flower >= 0 && flower < flowerCount) flowerPollen[flower] = flowerPollen[flower]! + 1;
    },
    rain(x, y) {
      disc(x, y, RAIN_RADIUS, (cell, share) => (water[cell] = Math.min(1, water[cell]! + RAIN_WATER * share)));
      holes.forEach((body, k) => {
        if (waterDistance([body], x, y) < RAIN_RADIUS) holeWater[k] = 1;
      });
      fillHoles(true);
    },
    shine(x, y) {
      disc(x, y, SHINE_RADIUS, (cell, share) => {
        water[cell] = Math.max(0, water[cell]! - SHINE_DRY * share);
        warmth[cell] = WARM_SECONDS;
      });
    },
    flowersNear(x, y, radius, found) {
      flowers.query(x, y, radius, found);
    },
  };

  function onMeadow(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < size && y < size;
  }
}

// How much of each cell of a meadow this many cells a side is dirt patch: the most of it found across the cell, so a
// patch's ground is brown to its edge. The patches never depend on the seed, so it is worked out once for each size.
const dirtBySize = new Map<number, Float32Array>();
function dirtCells(size: number): Float32Array {
  let dirt = dirtBySize.get(size);
  if (dirt !== undefined) return dirt;
  dirt = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let most = 0;
      for (let j = 0.125; j < 1; j += 0.25) for (let i = 0.125; i < 1; i += 0.25) most = Math.max(most, dirtAt(x + i - size / 2, y + j - size / 2));
      dirt[y * size + x] = most;
    }
  }
  dirtBySize.set(size, dirt);
  return dirt;
}

function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// How well a level suits growth: 1 at the ideal, falling away to 0 a span either side.
function suits(level: number, ideal: number, span: number): number {
  return Math.max(0, 1 - ((level - ideal) / span) ** 2);
}

function within(level: number, [low, high]: readonly [number, number]): boolean {
  return level >= low && level <= high;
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
