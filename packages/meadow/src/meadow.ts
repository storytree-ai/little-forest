import { TICK_SECONDS } from "./clock.ts";
import { DIRT_HALF, dirtAt } from "./dirt.ts";
import { createSpatialGrid } from "./spatial-grid.ts";
import { createFlow, FLOW_STEP } from "./flow.ts";
import { landAt, lower, naturalLand, raise, STREAM_SURFACE, streamBed } from "./terrain.ts";
import {
  nearestShore,
  OPEN_ABOVE,
  OPEN_BELOW,
  POOL_CELL,
  POOL_DRYING,
  RAIN_POUR,
  RAIN_RATE,
  STREAM_CARRIES,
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

// Grazed or dried, grass never falls below its floor (roots survive), so bare ground regrows: only too much sun kept up
// kills it (PARCH_SECONDS). Rounded to what a Float32Array holds, so a cell at the floor is exactly the floor.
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

// The water (water.ts) feeds the ground round it: out to FEED_REACH cells from its edge, each cell's water is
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
// Looking for higher ground (a rabbit's burrow, ADR-0039 D5), the meadow tries points HIGHER_STEP apart over its reach,
// and goes a cell further only for ground at least HIGHER_FOR higher; then it takes the nearest ground within BROW of the
// best, on the brow of the rise facing where it looked from, so a burrow is dug into the slope, not on the flat top.
const HIGHER_STEP = 0.3;
const HIGHER_FOR = 0.03;
const BROW = 0.1;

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
// Too much sun kills grass back to dirt (ADR-0039 D4; Mick, voice.note_ea0e72842e82: "too much sun dries out the grass";
// voice.note_c197148ba266: "She can always grow it back"). Where the sun is on cracked ground, its grass parches: the
// warning, while it dries to straw. Parched for PARCH_SECONDS of sun it dies, to none, below its floor, and its ground
// goes back to dirt; until then, water back up mends it three times as fast (ADR-0008: slow, with a warning rain can
// undo). Dead grass stays dead until its ground is green again, as she greens it or green spreads into it.
export const PARCH_SECONDS = 60;
const PARCH_MEND = 3;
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

// Her dig (ADR-0039; terrain.ts) goes in only where nothing stands within DIG_CLEAR of her cell's middle, beyond its own
// footprint: never under anything she planted, a still thing or a burrow.
export const DIG_CLEAR = 0.45;
// How often the meadow looks again at which of its cells stand under water, in ticks; and the water's steps a tick.
const WATER_LOOK = 5;
const FLOW_STEPS = Math.round(TICK_SECONDS / FLOW_STEP);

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
  // Whether the land's own water comes (ADR-0038 D5): the stream, and her weather's rain running down into its low
  // ground. Always in the game; a test of something else may do without it, so only the water it pours stands.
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
  // How far each cell's grass has parched under too much sun, 0 to 1, when it dies (PARCH_SECONDS).
  readonly parched: Float32Array;
  // 1 where the cell is open water, standing over its ground; and the water each cell is fed toward by the water (0 out
  // of its reach).
  readonly open: Uint8Array;
  readonly fed: Float32Array;
  // The land's height at each cell in cells up (terrain.ts), as she has dug and raised it, and as this forest opened.
  readonly height: Float32Array;
  readonly natural: Float32Array;
  // How high the land stands at (x, y), smoothly between the cells' middles: where everything on it stands.
  heightAt(x: number, y: number): number;
  // Counts each change to the land's heights, so its drawing knows when to draw it again.
  readonly landChanges: number;
  // How deep the water stands over each cell (flow.ts): rain run down into the low ground, her holes filled, a flood.
  readonly depth: Float32Array;
  // 1 for each cell of the stream's bed, whose water is held level (terrain.ts).
  readonly bed: Uint8Array;
  // The stream flowing in from the land's edge, which never dries (undefined without the land's own water); and the
  // standing water, a disc of it each open cell.
  readonly stream: WaterBody | undefined;
  readonly pools: readonly WaterBody[];
  // All the water the forest holds: the stream and the standing water.
  readonly allWater: readonly WaterBody[];
  // Counts each change to which cells stand under water, so what keeps clear of it knows when to look again.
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
  // Lowers the land at the cell she tapped (terrain.ts): a wide, soft patch, lower with each tap, that water runs into;
  // whether it did (not in the stream, never under anything planted, a still thing or a burrow).
  lower(x: number, y: number): boolean;
  // Raises the land at the cell she tapped: a round hill, higher with each tap; whether it did (not in the stream).
  raise(x: number, y: number): boolean;
  // The forest's still things (its trees, rocks, logs, ferns and bushes), each with its footprint, for what she plants
  // and makes to keep clear of; kept through a start-over.
  standStill(things: readonly Footprint[]): void;
  readonly still: readonly Footprint[];
  // The burrows the rabbits dug, oldest first: each stays until a start-over.
  readonly burrows: readonly Footprint[];
  // Digs a burrow at (x, y) if its footprint is free; whether it did.
  dig(x: number, y: number): boolean;
  // Counts each change to where things stand (a plant in or gone, the water spreading or drawing back, the still things
  // set, a start-over), so what is worked out from them (the animals' ways round) knows when to work it out again.
  readonly changes: number;
  // Tells the meadow of something else on the ground (the rabbits): whether a footprint this wide at (x, y) would come
  // up round one of them where it stands or is about to hop. The green grows nothing solid by itself where it would.
  walkedBy(occupied: (x: number, y: number, radius: number) => boolean): void;
  // Whether a footprint this wide at (x, y) is free: on the meadow, out of the water and clear of every other footprint.
  fits(x: number, y: number, radius: number): boolean;
  // The nearest free ground to (x, y) for a footprint this wide, up to ROOM_REACH off; undefined with none.
  room(x: number, y: number, radius: number): { x: number; y: number } | undefined;
  // The free ground within `reach` of (x, y) for a footprint this wide that stands highest, going further only for
  // ground higher by HIGHER_FOR a cell, where `allowed` lets it go: of that, the nearest within BROW of the best, on
  // the rise's brow; undefined with none. Rabbits dig their burrows on higher ground (ADR-0039 D5, Mick: "they naturally pick higher topology places to put their burrow").
  higherGround(x: number, y: number, radius: number, reach: number, allowed?: (x: number, y: number) => boolean): { x: number; y: number } | undefined;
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
  // Rain falls on a disc around (x, y), wetting it and pouring water there; sun shines on one, drying and warming it.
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
  const parched = new Float32Array(cells);
  // How long each cell's water has been held past the puddle or crack line, in seconds.
  const wetFor = new Float32Array(cells);
  const dryFor = new Float32Array(cells);
  const open = new Uint8Array(cells);
  const fed = new Float32Array(cells);
  // The stream runs the same course in every game, in its bed; the land's heights are each forest's own, drawn from its
  // seed at every start, and the water over them runs by itself.
  const stream = landWater ? streamIn(size) : undefined;
  const bed = streamBed(size, stream);
  const height = new Float32Array(cells);
  const natural = new Float32Array(cells);
  const flow = createFlow(size);
  flow.hold(bed, STREAM_SURFACE, STREAM_CARRIES);
  // How far each cell's middle lies from the stream's edge (Infinity without it), and from the nearest standing water.
  const fromStream = new Float32Array(cells).fill(Infinity);
  for (let cell = 0; stream !== undefined && cell < cells; cell += 1) fromStream[cell] = waterDistance([stream], (cell % size) + 0.5, Math.floor(cell / size) + 0.5);
  const fromPools = new Float32Array(cells);
  let pools: WaterBody[] = [];
  let allWater: readonly WaterBody[] = [];
  let waterChanges = 0;
  let landChanges = 0;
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
    for (const column of [warmth, puddle, cracked, parched, wetFor, dryFor, open, fed, lushFor]) column.fill(0);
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
    tries = 0;
    blossoms = 0;
    natural.set(naturalLand(fresh, size, stream));
    height.set(natural);
    landChanges += 1;
    flow.clear();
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

  function green(x: number, y: number): void {
    disc(x, y, GREEN_RADIUS, (cell, share) => {
      const away = (1 - share) * 2 * GREEN_RADIUS;
      ground[cell] = Math.max(ground[cell]!, Math.min(1, (GREEN_RADIUS - away) / (GREEN_RADIUS - GREEN_FULL)));
      grass[cell] = Math.max(grass[cell]!, capacity(cell));
    });
  }

  function fits(x: number, y: number, radius: number): boolean {
    if (x - radius < 0 || y - radius < 0 || x + radius > size || y + radius > size) return false;
    if (fromStreamAt(x, y) < radius || wetWithin(x, y, radius)) return false;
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

  function higherGround(x: number, y: number, radius: number, reach: number, allowed: (x: number, y: number) => boolean = () => true): { x: number; y: number } | undefined {
    const free: { x: number; y: number; away: number; score: number }[] = [];
    let bestScore = -Infinity;
    const steps = Math.floor(reach / HIGHER_STEP);
    for (let j = -steps; j <= steps; j += 1) {
      for (let i = -steps; i <= steps; i += 1) {
        const [px, py] = [x + i * HIGHER_STEP, y + j * HIGHER_STEP];
        const away = Math.hypot(i, j) * HIGHER_STEP;
        if (away > reach || !fits(px, py, radius) || !allowed(px, py)) continue;
        const score = landAt(height, size, px, py) - HIGHER_FOR * away;
        free.push({ x: px, y: py, away, score });
        bestScore = Math.max(bestScore, score);
      }
    }
    let best: { x: number; y: number; away: number } | undefined;
    for (const spot of free) if (spot.score >= bestScore - BROW && (best === undefined || spot.away < best.away)) best = spot;
    return best === undefined ? undefined : { x: best.x, y: best.y };
  }

  // How far (x, y) lies from the stream's edge: negative inside it, Infinity without it.
  function fromStreamAt(x: number, y: number): number {
    return stream === undefined ? Infinity : waterDistance([stream], x, y);
  }

  // Whether a footprint this wide at (x, y) would reach into a cell of standing water.
  function wetWithin(x: number, y: number, radius: number): boolean {
    const reach = radius + POOL_CELL;
    for (let j = Math.max(0, Math.floor(y - reach)); j <= Math.min(size - 1, Math.floor(y + reach)); j += 1) {
      for (let i = Math.max(0, Math.floor(x - reach)); i <= Math.min(size - 1, Math.floor(x + reach)); i += 1) {
        if (open[j * size + i] === 1 && Math.hypot(i + 0.5 - x, j + 0.5 - y) < reach) return true;
      }
    }
    return false;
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
    // The water runs: her weather's rain falls on all of it, and it dries really slowly, faster under her sun.
    const pouring = landWater && weather === "rain" ? RAIN_RATE : 0;
    const evaporating = POOL_DRYING * (weather === "sun" ? SUN_DRYING : 1);
    for (let step = 0; step < FLOW_STEPS; step += 1) flow.step(height, pouring, evaporating);
    if (ticks % WATER_LOOK === 0) lookAtWater();
    for (let cell = 0; cell < cells; cell += 1) {
      if (weather === "rain") water[cell] = Math.min(1, water[cell]! + raining);
      else if (weather === "sun") {
        water[cell] = Math.max(0, water[cell]! - drying);
        warmth[cell] = WARM_SECONDS;
      }
      if (open[cell] === 1) {
        water[cell] = FED_WATER;
        ground[cell] = 1;
        grass[cell] = GRASS_FLOOR;
        puddle[cell] = cracked[cell] = parched[cell] = 0;
        wetFor[cell] = dryFor[cell] = lushFor[cell] = 0;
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
      const now = grass[cell]!;
      if (now === 0 && ground[cell]! < GREEN_GROUND) {
        lushFor[cell] = 0;
        continue;
      }
      if (now > 0 && cracked[cell] === 1 && warm) parched[cell] = parched[cell]! + TICK_SECONDS / PARCH_SECONDS;
      else if (cracked[cell] === 0) parched[cell] = Math.max(0, parched[cell]! - (PARCH_MEND * TICK_SECONDS) / PARCH_SECONDS);
      if (parched[cell]! >= 1 - 1e-6) {
        grass[cell] = ground[cell] = parched[cell] = 0;
        lushFor[cell] = 0;
        continue;
      }
      const held = capacity(cell);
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

  // Her dig at the cell at (x, y), clear of every footprint by DIG_CLEAR (each plant's as it will be full grown).
  function lowerAt(x: number, y: number): boolean {
    if (!onMeadow(x, y)) return false;
    const [cx, cy] = [Math.floor(x) + 0.5, Math.floor(y) + 0.5];
    if (fromStreamAt(cx, cy) <= 0) return false;
    for (const thing of [...still, ...burrows]) if (Math.hypot(thing.x - cx, thing.y - cy) < DIG_CLEAR + thing.radius) return false;
    for (let flower = 0; flower < flowerCount; flower += 1) {
      if (Math.hypot(flowerX[flower]! - cx, flowerY[flower]! - cy) < DIG_CLEAR + PLANT_SPREAD[flowerKind[flower] as PlantKind]) return false;
    }
    if (!lower(height, natural, size, x, y, bed)) return false;
    landChanges += 1;
    return true;
  }

  function raiseAt(x: number, y: number): boolean {
    if (!onMeadow(x, y) || fromStreamAt(Math.floor(x) + 0.5, Math.floor(y) + 0.5) <= 0 || !raise(height, natural, size, x, y, bed)) return false;
    landChanges += 1;
    return true;
  }

  // Looks again at which cells stand under water, deeper than OPEN_ABOVE or, once open, still deeper than OPEN_BELOW
  // (the stream's bed is the stream's own); where that has changed, works out the water again.
  function lookAtWater(): void {
    let moved = false;
    for (let cell = 0; cell < cells; cell += 1) {
      const deep = flow.depth[cell]!;
      const wet = bed[cell] === 1 ? 0 : deep > OPEN_ABOVE ? 1 : deep < OPEN_BELOW ? 0 : open[cell]!;
      if (wet !== open[cell]) [open[cell], moved] = [wet, true];
    }
    if (moved) rewater();
  }

  // Works out the water again from the open cells: each a disc of standing water, and how the ground round all the water
  // is fed, by how far each cell lies from it (a two-pass chamfer distance over the cells, from the open cells' middles).
  function rewater(): void {
    pools = [];
    for (let cell = 0; cell < cells; cell += 1) {
      fromPools[cell] = open[cell] === 1 ? 0 : Infinity;
      if (open[cell] === 1) pools.push({ points: [(cell % size) + 0.5, Math.floor(cell / size) + 0.5], radius: POOL_CELL });
    }
    allWater = stream === undefined ? pools : [stream, ...pools];
    if (pools.length > 0) chamfer(fromPools, size);
    for (let cell = 0; cell < cells; cell += 1) {
      const away = Math.min(fromStream[cell]!, fromPools[cell]! - POOL_CELL);
      fed[cell] = away < FEED_REACH ? FED_WATER - (FED_WATER - GROUND_DRY) * (Math.max(0, away) / FEED_REACH) : 0;
    }
    waterChanges += 1;
    changes += 1;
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
    parched,
    open,
    fed,
    height,
    natural,
    heightAt: (x, y) => landAt(height, size, x, y),
    get landChanges() {
      return landChanges;
    },
    depth: flow.depth,
    bed,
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
    higherGround,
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
    lower: lowerAt,
    raise: raiseAt,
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
      disc(x, y, RAIN_RADIUS, (cell, share) => {
        water[cell] = Math.min(1, water[cell]! + RAIN_WATER * share);
        if (bed[cell] === 0) flow.depth[cell] = flow.depth[cell]! + RAIN_POUR * share;
      });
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

// Each cell's distance to the nearest cell holding 0, over cells a step or a diagonal apart, in place: two passes, down
// and back up (Borgefors's chamfer distance).
function chamfer(distance: Float32Array, size: number): void {
  const diagonal = Math.SQRT2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const cell = y * size + x;
      let d = distance[cell]!;
      if (x > 0) d = Math.min(d, distance[cell - 1]! + 1);
      if (y > 0) d = Math.min(d, distance[cell - size]! + 1);
      if (x > 0 && y > 0) d = Math.min(d, distance[cell - size - 1]! + diagonal);
      if (x < size - 1 && y > 0) d = Math.min(d, distance[cell - size + 1]! + diagonal);
      distance[cell] = d;
    }
  }
  for (let y = size - 1; y >= 0; y -= 1) {
    for (let x = size - 1; x >= 0; x -= 1) {
      const cell = y * size + x;
      let d = distance[cell]!;
      if (x < size - 1) d = Math.min(d, distance[cell + 1]! + 1);
      if (y < size - 1) d = Math.min(d, distance[cell + size]! + 1);
      if (x < size - 1 && y < size - 1) d = Math.min(d, distance[cell + size + 1]! + diagonal);
      if (x > 0 && y < size - 1) d = Math.min(d, distance[cell + size - 1]! + diagonal);
      distance[cell] = d;
    }
  }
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
