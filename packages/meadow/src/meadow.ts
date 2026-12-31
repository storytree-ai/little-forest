import { TICK_HZ, TICK_SECONDS } from "./clock.ts";
import { type TimeOfDay, timeOfDay } from "./day.ts";
import { DIRT_HALF, dirtAt } from "./dirt.ts";
import { createSpatialGrid } from "./spatial-grid.ts";
import { createFlow, FLOW_STEP } from "./flow.ts";
import { createLilies, type Lily } from "./lilies.ts";
import { createRiver, FOOTHILLS, type River, RIVER_EMPTIES, RIVER_FILLS, RIVER_OPENS, slopeAt, TRICKLE, VALLEY } from "./river.ts";
import { landAt, lower, naturalHeights, raise } from "./terrain.ts";
import {
  creep,
  CREEPS_AFTER,
  CREEPS_BACK,
  CREEPS_MOST,
  CREEPS_OVER,
  CREEPS_SHEDS,
  FLOOD_SINKS,
  nearestShore,
  OPEN_ABOVE,
  OPEN_BELOW,
  POOL_CELL,
  POOL_DRYING,
  POOL_KEEPS,
  RAIN_POUR,
  RAIN_RATE,
  RAIN_SINKS,
  type WaterBody,
} from "./water.ts";
import { createWashing, HOLDS_ROUND, WASH_LOOK } from "./washing.ts";
import { createWeatherCycle, type Weather } from "./weather-cycle.ts";

export type { Weather, WeatherSetting } from "./weather-cycle.ts";

// The living meadow, headless: a square of cells, each with its ground (brown dirt to lush green), its grass, soil
// water and sunlight, and a pool of plants: the flowers that open by themselves in lush grass (ADR-0039) and the
// flowers they seed, and the long grass, shrubs and saplings that grow into trees which lush green grows by itself
// (ADR-0038 D3), each with its kind, its health and whether it was sown (only a test or the harness sows). Green spreads from green where there is water. A flower's bloom sets seed,
// faster the more bees and butterflies visit it, and its seed sprouts on free, comfortable green ground nearby with
// enough water, greening the ground round it. Rain comes and goes over the whole map by itself, or her switch holds rain
// or sun until she lets it go (ADR-0051 D9); water left standing drowns everything in it but the trees, and too little cracks the
// ground, and the plants there droop or wilt, then die; and land left long without water turns to desert. Structure of arrays in typed arrays, so a minute of forest runs in milliseconds and a test can read every cell.
// It advances only by tick(), one fixed step of the clock, and draws on nothing but its seed.

// How many cells a side of the meadow lives at once, round where she is: one per ground cell of the stage. A meadow is
// this big unless told otherwise, and then all of it lives.
export const MEADOW_SIZE = 48;
// The game's forest (ADR-0040 D5; Mick, voice.note_8dcf10197daa: "the map is much bigger so as you walk around, you actually
// explore more of the map"): this many cells a side, four of her screens and more each way from where she starts. It opens
// there on the same land a meadow of MEADOW_SIZE does. The rest is made from the seed CHUNK cells square at a time as she
// comes near, each chunk from a stream of its own, so it is the same whichever way she comes to it. Only the MEADOW_SIZE
// cells round her live (their water, ground, grass and plants), moving with her LIVE_STEP cells at a time; the rest stays
// exactly as it is till she comes back (voice.note_8e55628e823e: "Makes sense"), so a bigger map costs no more to run. She
// walks no nearer its edge than half of what lives, so the edge is never seen.
export const FOREST_SIZE = 240;
const CHUNK = 8;
const LIVE_STEP = 4;
// The most plants the pool holds, in a meadow and in the whole forest. Every other limit on them is on those near her.
const PLANTS_MOST = 256;
const FOREST_PLANTS_MOST = 2048;
// Nothing grows this near the map's edge, in cells.
const RIM = MEADOW_SIZE / 2 - DIRT_HALF;
// The river's banks open green (ADR-0046 D1), but for lush, so nothing grows there till her rain has fallen or the water has
// fed them a while: this green at the water, to none this many cells off.
const BANKS_GREEN = 0.92;
const BANKS_REACH = 5;
// And it drains the land this near it, in cells, so that holds less of her rain than the rest of the map does.
const DRAINS_REACH = 13;

// Grazed or dried, grass never falls below its floor (roots survive), so bare ground regrows. Rounded to
// what a Float32Array holds, so a cell at the floor is exactly the floor.
export const GRASS_FLOOR = Math.fround(0.08);
// The most grass the best-watered, sunniest cell holds.
export const GRASS_MOST = 0.95;
// Logistic growth rate per second: a bare cell is meadow again in about half a minute.
export const GRASS_GROWTH = 0.15;
// How fast grass above what its ground can hold dies back, per second: slower than it grows, so trouble shows for a
// minute or so and can be undone.
export const GRASS_DIEBACK = 0.04;
// The grass's hidden health (ADR-0051 D7; Mick, voice.note_d5df22d9135b: "as the score goes down, so rabbits eating it, too
// much sunlight, not enough water, the grass just shrinks"): each cell's, 0 to 1, never shown but by the grass's height, which
// it holds to that share of what its ground, water and sun would let it grow to. Eating lowers it by the share of that eaten, and the
// ground under it stays green, so no dirt is left in the middle of grass. Once the land has gone DRY_FROM without water (below)
// the sun lowers it, more and more, at up to SUN_WEARS a second in good sun, and water under GROUND_DRY by THIRST_WEARS for
// each step under. What raises it: her working there, at HER_MENDS a second; rain, and the ground still wet for WET_AFTER
// seconds after it, at RAIN_MENDS_GRASS; and water near by, at up to WATER_MENDS, most at its edge, where the sun wears nothing. With
// none of them it holds as it is. All of it takes minutes ("it's a forest stuff changes slowly"). Grass at LUSH_HEALTH or more, on
// lush ground, is lush.
export const SUN_WEARS = 1 / 400;
export const THIRST_WEARS = 1 / 120;
export const HER_MENDS = 1 / 120;
export const RAIN_MENDS_GRASS = 1 / 240;
export const WET_AFTER = 120;
export const WATER_MENDS = 1 / 600;
export const LUSH_HEALTH = 0.7;

// The living ground (ADR-0032, ADR-0038 D3): each cell's ground is somewhere between brown dirt (0) and lush green (1),
// and below BROWNING its grass grows only as far as its ground is green, so grass on browning ground dies back and the
// rabbits find less there. A fresh forest opens mostly dirt, at DIRT_GROUND: green only in a few of its wetter hollows
// (where the water's wave rises past GREEN_START) and where she starts, and brown in the dirt patches. Ground at
// GREEN_GROUND or more is green: a seed takes there. The green she starts on is a disc this wide (radius, in cells), a
// dirt patch's width: all green out to GREEN_FULL, less so toward its edge, its grass lush.
export const GREEN_RADIUS = 2.6;
export const GREEN_FULL = 1.6;
export const DIRT_GROUND = 0;
export const GREEN_GROUND = 0.8;
export const BROWNING = 0.8;
const GREEN_START = 0.4;
// Where she stands still the ground is seeded and greens to a first stage, spreading outward from her (ADR-0046 D4; Mick,
// voice.note_38122e9c096f: "where ever she walks and stays still gets seeded and greens to the first stage, she adds water to
// make it perm or it needs to be a non desert space else as soon as she moves away the grass fades away"): ground at
// FIRST_GREEN, just short of LUSH_GROUND, so it is drawn as grass and no more grows in it till water greens it further, its
// grass as full as it holds, for the rabbits. The patch reaches PATCH_FIRST cells from her at first and PATCH_MOST after PATCH_SECONDS,
// as much new ground each second, green to a cell from its edge.
// On desert it stands only while she does: once she leaves it yellows, thins and is desert again over FADE_SECONDS, unless
// rain or standing water comes to it first. Anywhere else it lasts, even in a dry corner, till a drought browns the land.
export const FIRST_GREEN = 0.94;
export const PATCH_FIRST = 1.8;
export const PATCH_MOST = 4.5;
export const PATCH_SECONDS = 18;
export const FADE_SECONDS = 25;
// It only yellows for this share of that, and then thins: bare earth never shows the moment she goes.
const FADE_YELLOWS = 0.25;
// How much she has greened is counted by the ground she has stood over, each cell once in a forest, not by her stops: this
// many cells of it are one greening, so stopping again and again on one spot brings no rabbits (animals' rabbits.ts).
export const GREENING_CELLS = 12;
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
// FEED_RATE of the gap a second; and its ground greens at up to WATER_GREENING a second, most at the water's edge: slowly, for
// rain pools all over the map (ADR-0043 D4). The
// open water itself grows no grass and never puddles or cracks. FED_WATER is in the flowers' comfortable band and
// under the puddle line, so the plants beside it grow and none drowns.
export const FEED_REACH = 5;
export const FED_WATER = 0.8;
export const FEED_RATE = 1 / 6;
export const WATER_GREENING = 1 / 600;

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
// at half grown: slowly, in sight, a flower in some twenty seconds (ADR-0040 D4), a tree in a minute and a half.
export const GROWTH_SECONDS = [21, 45, 90, 30] as const;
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
// ... whenever the grass grows and that space becomes lush"): once a cell has been lush for FLOWER_AFTER seconds and its
// grass stands at FLOWER_GRASS or more, a flower opens somewhere in it at FLOWER_RATE a second, never within
// FLOWER_SPACING cells of another flower. So they are few and stand apart (ADR-0043 D5; Mick, voice.note_6bff9137f4b4: "The
// flowers are too frequent and annoying"), about half of what they were, yet a glade she greens has the six blooms that
// draw the first bee (animals' bees.ts) within two minutes; and the bees' seeds come up between them (SEEDLING_SPACING), so
// bees still make a third more of them. They count among the wild flowers (WILD_MOST). Drawn from
// a stream of their own.
export const FLOWER_AFTER = 15;
export const FLOWER_GRASS = 0.6;
export const FLOWER_RATE = 1 / 120;
export const FLOWER_SPACING = 2.4;
// Where her tap lands on something, the plant goes to the nearest free ground up to this far off, in cells, looking
// every ROOM_STEP outward.
export const ROOM_REACH = 4;
const ROOM_STEP = 0.2;
// The flowers that open by her door overnight (openBy): this many, this far off, and grown this far as they come up, so that
// they open as she comes out; and how wide each greens dry ground.
const DOOR_FLOWERS = 3;
const [DOOR_NEAR, DOOR_FAR] = [1.2, 4];
const DOOR_GROWN = 0.45;
const DOOR_GREEN = 1;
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
// Natural weather brings long sunny spells and shorter rains from the forest's seed (ADR-0051 D9). Her one switch can
// instead hold sun or rain over the whole map until she lets it go (replacing ADR-0043 D3; Mick, voice.note_70af83e71050:
// "rain happens randomly every once in a while, but if she wants, she can make it happen more frequently and keep it on").
// The sky changes at once and the land answers slowly (D4). Rain draws each cell's water up toward the level it soaks
// to, RAIN_SOAK of the gap a second: RAIN_WET, inside the flowers' comfortable band and wet enough for green to spread,
// where the ground is middling, and RAIN_LEAN more or less for each step it rests wetter or drier, so only the wettest
// ground puddles, after some minutes of it. While it rains nothing dries.
export const RAIN_WET = 0.78;
const RAIN_LEAN = 0.4;
export const RAIN_SOAK = 1 / 60;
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
// A flood clears every plant that is not a tree (ADR-0046 D5; Mick, voice.note_6c5d0956644c: "Flooding can the the natural
// clearing for anything that's not a tree"): one standing in open water, still or moving, or in a puddle droops, and any
// plant on cracked ground wilts, a tree too. It loses health at HEALTH_LOSS a second, dying at none (about half a minute after
// the warning shows). Out of harm it regains health three times as fast. The grass under open water thins to its floor and
// its ground goes bare as slowly, and greens again, once the water goes, from the green beside it. (A puddle is ground
// soaked, with no water seen over it: its grass comes up again as it was.)
export const HEALTH_LOSS = 1 / 30;
export const HEALTH_GAIN = 1 / 10;
// A flower wilts sooner (ADR-0043 D5; Mick, voice.note_6bff9137f4b4: "they also don't die easily so you sometimes get a
// flower in the middle of a dessert"): once its ground has gone without water past DRY_AFTER, as the grass turns to straw,
// it droops, losing health at THIRST a second, so it is gone in a little over a minute, before the ground cracks. Any rain
// stops that at once, and nothing thirsts till DRY_HOLDS after it; and on desert no flower lives at all.
export const THIRST = 1 / 75;

// Land left long without water turns to desert (ADR-0040 D3, ADR-0041 D5; Mick, voice.note_c6f5f5ae92fa: "dry out uh, the
// land as well as uh, kill the plants and turn the area into more of a desert"). Each cell counts the seconds it has gone
// without: up to DRY_FROM, over a minute even for the driest ground, nothing shows (ADR-0043 D4; Mick,
// voice.note_0832dc6e17eb: "you have to not rain for a good minute or so before you notice a drying effect"); from there to
// DRY_AFTER its grass is drawn paler and paler (dry, 0 to 1); then its soil stands nearly dry, at WARNING_WATER, and by the
// rules above its grass goes to straw and its ground browns, the warning; from CRACKS_FROM the last of its water goes, so
// it cracks, and its bushes and trees wilt and die, its flowers long gone (THIRST); and from DESERT_AFTER to DESERT_SECONDS sand comes in over it. Naturally drier ground goes a little sooner and wetter a little
// later, so it comes in patches. Land the water feeds never comes to the warning while the water stands: beside it, it does not
// even pale, further off it pales the more (by FED_PALES times how far it is of the water's reach), and what had gone without
// longer than that makes up FED_MENDS seconds each second.
// Rain makes up RAIN_MENDS each second, so a minute or so of it saves land at the warning and a few minutes bring back
// a desert, to bare earth first. And however dry the land already was, nothing dries further for DRY_HOLDS seconds after the rain
// stops. One short rain on a desert must make up enough that its mud greens before the sun has it sand again.
// The ground she stands still on starts its time again, and only that: the rest of the land in her sight dries
// unless it rains. But once the sun has been out for DRY_AFTER, only water starts it again (ADR-0051 D10; Mick,
// voice.note_1bbda09b7d57: "it'll dry out and the whole thing just becomes desert"): her dance still greens the ground,
// which pales again after she leaves, and its drought goes on counting under her. Else, left alone, she would keep all the
// land she works on green for ever.
export const DRY_FROM = 80;
export const DRY_HOLDS = 60;
export const DRY_AFTER = 300;
export const CRACKS_FROM = 540;
const WARNING_WATER = 0.17;
// How long the soil takes over each of those falls, in seconds, and what share of the gap it loses a second meanwhile.
const DRIES_OVER = 60;
const DRIES_AT = 1 / 30;
export const DESERT_AFTER = 600;
export const DESERT_SECONDS = 720;
const RAIN_MENDS = 5;
const FED_MENDS = 10;
const FED_PALES = 1.6;
// Rain returns a desert by stages (ADR-0051 D10): first its sand darkens to wet earth, then a first green washes over
// the mud, and only then grass grows. A drained flood can join the same recovery. Ordinary wet dirt still stays dirt:
// only a cell that was desert, or bared by standing water, is marked to recover this way.
export const MUD_SECONDS = 25;
export const FIRST_GREEN_SECONDS = 45;
export const RECOVERY_LUSH_SECONDS = 30;
const RECOVERING = -1;
const FLOOD_RECOVERING = -2;
const SAND_LEFT = 0.05;
// And the desert's mirror (ADR-0040 D7; Mick, voice.note_499e6a718ea6: "you just need to make it really gradual ... have a decent
// duration of time before it starts turning into a water biome"): each cell counts the seconds water has stood on it, or right by
// it, and counts back down as slowly while it does not, so water that comes and goes adds up only where it stands more than not. Up
// to SWAMP_AFTER nothing shows: most of a flood has long run off by then (one spell of rain leaves water that long only in the
// deepest hollows). From there to SWAMP_SECONDS the ground turns to swamp (swamp, 0 to 1), with lilies on the water (lilies.ts),
// and then frogs come (animals' frogs.ts). In the river it stands only in the slow bends (river.ts), and not while that is a trickle.
export const SWAMP_AFTER = 480;
export const SWAMP_SECONDS = 1080;
// Water lasts once it has stood on a cell this long, in seconds, without a break: a pond, or the river while it is no trickle, and
// never a flood that runs off again. Fish live in no other (animals' fish.ts; ADR-0040 D7).
export const LASTS_AFTER = SWAMP_AFTER;
// Only the land round her lives, but the weather is the whole map's (ADR-0043 D3): as she walks, each cell that comes to
// live again, or for the first time, is brought on to what the weather since has made of it, by the same rules, in steps of
// CATCH_STEP seconds over the last CATCH_MOST of them (before that hardly matters: in as long, sun makes a desert and rain
// soaks one). The water rain left standing on it is laid in its hollows: as much, over the CATCH_ROUND cells round each
// CATCH_TILE cells square, as stands on the land round her. They come to live well past what she sees, so CATCH_A_TIME of
// them are brought on at a time, a frame or a tick each, and none is held up.
const CATCH_A_TIME = 48;
const CATCH_STEP = 10;
const CATCH_MOST = 1200;
const CATCH_TILE = 4;
const POOLS_AFTER = 40;
const CATCH_ROUND = 4;

// The glade: the middle of the meadow, GLADE_HALF cells either side of its middle, where she starts and the rabbits
// graze.
export const GLADE_HALF = 5;
// A bloom sets seed at SEED_RATE a second on its own, and up to 1 + POLLINATION_MOST times that as bees and butterflies
// visit it: the
// benefit saturates with its recent visits, 1 + b*V/(V + h) (Holland and DeAngelis), so the loop climbs then levels.
// A visit counts 1, fading at POLLEN_FADE a second.
export const SEED_RATE = 1 / 200;
export const POLLINATION_MOST = 3;
export const POLLINATION_HALF = 0.5;
export const POLLEN_FADE = 1 / 30;
// A set seed lands SPROUT_NEAR to SPROUT_FAR cells from its flower, and takes only on the land, on comfortable ground
// with no plant within SPROUT_SPACING and no flower within SEEDLING_SPACING, so no patch fills with them (ADR-0043 D5).
export const SPROUT_NEAR = 0.8;
export const SPROUT_FAR = 2.5;
export const SPROUT_SPACING = 1.1;
export const SEEDLING_SPACING = 1.4;
// The forest greens itself (ADR-0032; Mick, voice.note_4b6c49323dac: "with enough water, the map should just green
// with flowers and stuff by itself"): a seed takes only on ground with at least SPREAD_WATER of water, wetter than a dry
// forest's middle and short of a puddle, which rain kept up, its pools and the wet hollows give. Where one
// takes, it greens the ground in a disc SPROUT_GREEN cells round it, lush at its middle and wide enough for how far apart
// the flowers stand, so a dirt patch among her
// watered blooms greens as they spread into it. The room on wet ground holds the spread, and never more than WILD_MOST
// wild flowers stand at once, so the forest stays a forest and the pool keeps room for what she plants.
export const SPREAD_WATER = 0.6;
export const SPROUT_GREEN = 2;
export const WILD_MOST = 100;

// How much faster a bloom with this many recent visits sets seed.
export function pollinationBoost(visits: number): number {
  return 1 + (POLLINATION_MOST * visits) / (visits + POLLINATION_HALF);
}

// A forest that opens as desert (ADR-0046 D6) opens as land long left dry: sand and cracks to every side, nothing green, the river
// nearly dry. Her opening dance wakes a patch of it this far round her, in cells: lush to a cell and a half from its edge and
// watered, so it lasts as any lush ground does, and flowers open in it. Then the river comes down to this level.
export const WOKEN_RADIUS = 4.2;
const WOKEN_EDGE = 1.5;
export const RIVER_WOKEN = 0.75;

// How far from her, in cells, the patch reaches once she has stood still and greened for this many seconds.
export function patchRadius(seconds: number): number {
  const spread = Math.min(1, Math.max(0, seconds / PATCH_SECONDS));
  return Math.sqrt(PATCH_FIRST ** 2 + (PATCH_MOST ** 2 - PATCH_FIRST ** 2) * spread);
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
const FLOOD_SINKING = { over: POOL_KEEPS, sinks: FLOOD_SINKS };
const RAIN_SINKING = { over: POOL_KEEPS, sinks: RAIN_SINKS };

// The cells living now, round her: from minX and minY up to maxX and maxY. A new one each time it moves on.
export interface Area {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

// A place in the forest, a glade's square of cells round its middle (x, y): what her work is read over (the rabbits it
// brings, the forest's health). Where she starts is the first, and wherever she goes there is one round her: the same one
// while she keeps to it, and one she has greened in is known again when she comes back to it.
export interface Place extends Area {
  readonly x: number;
  readonly y: number;
  // How many cells she has greened there (GREENING_CELLS to a greening); and whether it is remembered though she never has (a rabbit lives there).
  readonly greened: number;
  kept: boolean;
}

// What is harming a plant, or last harmed it while it is still recovering.
export const HEALTHY = 0;
export const DROWNING = 1;
export const WILTING = 2;
export type Harm = typeof HEALTHY | typeof DROWNING | typeof WILTING;

// A thing's footprint: the disc round where it stands, in cells, that nothing else goes in. A solid one the animals go
// round too; a soft one (a fern) they pass through. A bush or a tree gives shelter from the rain beside it.
export interface Footprint {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly solid?: boolean;
  readonly shelter?: boolean;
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
  // Whether the land's own water comes (ADR-0038 D5): her weather's rain running down into its low
  // ground, and on the bigger map the river, with the slope it runs down (ADR-0046 D1). Always in the game; a test of something else may do without it, so only the water it pours stands.
  landWater?: boolean;
  // Whether land left without water dries (ADR-0041 D5): always in the game; a test of something else over many minutes
  // may turn it off, so its ground keeps the water it was given.
  drying?: boolean;
  // Whether it opens as desert (ADR-0046 D6): always in the game; a test or a picture check of something else opens green, as if
  // her opening were long past.
  desert?: boolean;
}

export interface Meadow {
  readonly size: number;
  // Where she is, which the forest lives round; how far across it she can walk (both axes); and the cells living now.
  readonly focus: { readonly x: number; readonly y: number };
  readonly reach: { readonly min: number; readonly max: number };
  readonly live: Area;
  // The place she is in.
  readonly place: Place;
  // She is at (x, y) now, or as near as she can walk: the land near there is made, and lives.
  follow(x: number, y: number): void;
  // Per cell, row by row (cell = y * size + x), each 0..1.
  readonly ground: Float32Array;
  readonly grass: Float32Array;
  // The grass's hidden health, which its height follows; never drawn.
  readonly grassHealth: Float32Array;
  readonly water: Float32Array;
  readonly sun: Float32Array;
  // The level each cell's water soaks back toward when left alone.
  readonly restWater: Float32Array;
  // 1 where the cell holds a puddle, or its ground is cracked dry.
  readonly puddle: Uint8Array;
  readonly cracked: Uint8Array;
  // How far each cell has dried toward the warning, 0 to 1: how much paler its grass is drawn.
  readonly dry: Float32Array;
  // How far each cell has turned to desert, 0 to 1.
  readonly desert: Float32Array;
  // How far rain-darkened earth shows through on a cell recovering from desert or a drained flood, 0 to 1.
  readonly wetEarth: Float32Array;
  // How far each cell has turned to swamp, 0 to 1; and the water lilies (lilies.ts).
  readonly swamp: Float32Array;
  readonly lilies: readonly Lily[];
  // How long water has stood on each cell without a break, in seconds, up to LASTS_AFTER, from when it is lasting water.
  readonly lasted: Float32Array;
  // 1 where the cell is open water, standing over its ground; and the water each cell is fed toward by the water (0 out
  // of its reach).
  readonly open: Uint8Array;
  readonly fed: Float32Array;
  // How far a flood has gone toward clearing the ferns and bushes the forest was set out with, 0 to 1, by the cell they
  // stand on: as a plant's health it mends if the water goes in time, but once 1 they are gone, till a start-over.
  readonly washed: Float32Array;
  // The river, on the bigger map (river.ts); how high it stands now, 0 nearly dry to 1 full; and how high the long slope it
  // runs down stands at y, hills and hollows left out (0 all over a meadow with no river).
  readonly river: River | undefined;
  readonly riverLevel: number;
  slopeAt(y: number): number;
  // The land's height at each cell in cells up (terrain.ts), as the water has worn it (washing.ts), and as this forest opened.
  readonly height: Float32Array;
  readonly natural: Float32Array;
  // How high the land stands at (x, y), smoothly between the cells' middles: where everything on it stands.
  heightAt(x: number, y: number): number;
  // How muddy the water on each cell runs, 0 to 1: where it is wearing the land away (washing.ts).
  readonly mud: Float32Array;
  // Counts each change to the land's heights, so its drawing knows when to draw it again.
  readonly landChanges: number;
  // How deep the water stands over each cell (flow.ts): rain run down into the low ground, her holes filled, a flood.
  readonly depth: Float32Array;
  // The standing water among the living cells, a disc of it each open cell: all the water there is.
  readonly pools: readonly WaterBody[];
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
  // Where she starts: cells from min to max on both axes.
  readonly glade: { min: number; max: number };
  readonly ticks: number;
  // The time of day (day.ts): morning as it opens, then on by its ticks.
  readonly time: TimeOfDay;
  tick(): void;
  // Starts over: a fresh meadow from this seed, as createMeadow makes one, with nothing she planted left.
  reset(seed: number): void;
  // What a cell's ground, water and sun, and its grass's health, let its grass grow to.
  capacity(cell: number): number;
  // Eats grass from the cell at (x, y), never below the floor, and lowers its health by as much of it as was eaten.
  graze(x: number, y: number, amount: number): void;
  // She stands still at (x, y) and has greened there this long, in seconds: the ground round her is green to its first
  // stage as far as patchRadius, and is kept so till she leaves. It plants nothing.
  stay(x: number, y: number, seconds: number): void;
  leave(): void;
  // Her opening dance, never her play (ADR-0046 D6): the desert round (x, y) wakes this far, to last, and is not counted as her
  // greening; and the river comes down from the mountains, to this level if it stands lower.
  wake(x: number, y: number, radius: number): void;
  riseTo(level: number): void;
  // For tests and the harnesses only, never her play: lush green at once in a disc round (x, y), to last, counted as one
  // greening. It plants nothing.
  green(x: number, y: number): void;
  // How many greenings' worth of ground she has greened since the meadow started, each cell of it once (GREENING_CELLS;
  // the green it starts with not among them).
  readonly greened: number;
  // And how many of those in the places whose middles stand within `reach` cells, either way, of the one she is in.
  greenedNear(reach: number): number;
  // Seconds each cell has been lush, toward what it grows by itself.
  readonly lushFor: Float32Array;
  // Lowers the land at the cell at (x, y) (terrain.ts): a wide, soft patch, lower each time, that water runs into;
  // whether it did (never under a plant, a still thing or a burrow). For tests and the harnesses only, as raise is, never her
  // play: no control of hers shapes the land (ADR-0043 D1).
  lower(x: number, y: number): boolean;
  // Raises the land at the cell at (x, y): a round hill, higher each time; whether it did.
  raise(x: number, y: number): boolean;
  // The forest's still things (its trees, rocks, logs, ferns and bushes), each with its footprint, for what she plants
  // and makes to keep clear of; kept through a start-over.
  standStill(things: readonly Footprint[]): void;
  readonly still: readonly Footprint[];
  // Overnight a few flowers come up on free ground round her door at (x, y), in bloom by the morning, the ground under each greened
  // to last if it was dry (ADR-0051 D12); how many: three where flowers are few there, else one, and none where water stands all round.
  openBy(x: number, y: number): number;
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
  // The nearest free ground to (x, y) for a footprint this wide, up to ROOM_REACH off; undefined with none. With
  // `plants` false, ground a plant stands on is free too.
  room(x: number, y: number, radius: number, plants?: boolean): { x: number; y: number } | undefined;
  // The free ground within `reach` of (x, y) for a footprint this wide that stands highest, going further only for
  // ground higher by HIGHER_FOR a cell, where `allowed` lets it go: of that, the nearest within BROW of the best, on
  // the rise's brow; undefined with none. Rabbits dig their burrows on higher ground (ADR-0039 D5, Mick: "they naturally pick higher topology places to put their burrow").
  higherGround(x: number, y: number, radius: number, reach: number, allowed?: (x: number, y: number) => boolean): { x: number; y: number } | undefined;
  // The nearest point of the water's edge to (x, y), and how far it is; undefined with no water near her.
  nearestWater(x: number, y: number): { x: number; y: number; distance: number } | undefined;
  // For tests and the harnesses only, never her play (no tap plants anything, ADR-0039): sows a seedling at (x, y) in
  // cell units, a flower unless another kind is given: there if its footprint is free, else on the nearest free ground;
  // its index, or -1 if off the meadow, with no room near or the pool full.
  plant(x: number, y: number, kind?: PlantKind): number;
  // For the performance harness only, never her play: a wild plant of this kind just at (x, y), packed closer than
  // footprints allow, to measure the frame rate at a crowd. Its index, or -1 if off the meadow or the pool is full.
  crowdIn(x: number, y: number, kind: PlantKind): number;
  // And a lily there, likewise: with no water under it, it lasts under two minutes.
  floatIn(x: number, y: number): void;
  stage(flower: number): FlowerStage;
  // What is harming the flower, or last harmed it while it recovers; HEALTHY at full health.
  harm(flower: number): Harm;
  // A bee visits the flower.
  pollinate(flower: number): void;
  // The weather now, over the whole map: clear, and sunny, or rain.
  readonly weather: Weather;
  // Whether her switch is keeping this weather on; false while natural weather comes and goes.
  readonly weatherHeld: boolean;
  // Switches it at once and keeps it so, whatever natural weather would have done.
  switchTo(weather: Weather): void;
  // Lets the weather come and go by itself again, starting with the weather now.
  releaseWeather(): void;
  // For tests and the harnesses only: one spot's shower. Rain falls on a disc around (x, y), wetting it and pouring water there.
  rain(x: number, y: number): void;
  flowersNear(x: number, y: number, radius: number, found: (flower: number) => void): void;
}

export function createMeadow({ seed = 1, size = MEADOW_SIZE, maxFlowers = size > MEADOW_SIZE ? FOREST_PLANTS_MOST : PLANTS_MOST, growing = true, flowering = true, landWater = true, drying = true, desert: sandy = false }: MeadowOptions = {}): Meadow {
  const cells = size * size;
  const ground = new Float32Array(cells);
  const grass = new Float32Array(cells);
  const grassHealth = new Float32Array(cells);
  const water = new Float32Array(cells);
  const sun = new Float32Array(cells);
  const restWater = new Float32Array(cells);
  const puddle = new Uint8Array(cells);
  const cracked = new Uint8Array(cells);
  const dry = new Float32Array(cells);
  const desert = new Float32Array(cells);
  const wetEarth = new Float32Array(cells);
  // Seconds of wet recovery after the sand has gone; RECOVERING marks ground still waiting for that.
  const recovery = new Float32Array(cells);
  // How long each cell has gone without water, in seconds, up to DESERT_SECONDS.
  const without = new Float32Array(cells);
  // How long water has stood on each cell or right by it, in seconds, up to SWAMP_SECONDS; where it does now (2 on it, 1 by it); and
  // which cells of the river are its slow bends.
  const stood = new Float32Array(cells);
  const swamp = new Float32Array(cells);
  const lasted = new Float32Array(cells);
  const lingers = new Uint8Array(cells);
  const slow = new Uint8Array(cells);
  // For her green standing on what was desert, or in a drought: how long without water that ground had gone, to go back to as it fades; 0
  // where her green lasts. And the cells she has ever stood over (1), or woken in her opening (2).
  const fleeting = new Float32Array(cells);
  const stoodOver = new Uint8Array(cells);
  // The patch she stands in and greens, while she does, and how far it had been greened before.
  let patch: { x: number; y: number; radius: number; before: number } | undefined;
  // How long each cell's water has been held past the puddle or crack line, in seconds.
  const wetFor = new Float32Array(cells);
  const dryFor = new Float32Array(cells);
  const open = new Uint8Array(cells);
  const fed = new Float32Array(cells);
  const washed = new Float32Array(cells);
  // The land's heights are each forest's own, drawn from its seed at every start, and the water over them runs by itself.
  const height = new Float32Array(cells);
  const natural = new Float32Array(cells);
  const flow = createFlow(size);
  // The river of this forest, and its level; the cells of its channel among those living, how high its bed's water surface stands
  // at each when it is empty of level, and how deep it is held there. And which cells are its channel (2), its valley floor (1) or other land it drains (3).
  const rivered = size > MEADOW_SIZE && landWater;
  let river: River | undefined;
  let riverLevel = 0;
  let riverCells = new Int32Array(0);
  let riverFrom = new Float32Array(0);
  let riverDepths = new Float32Array(0);
  const valley = new Uint8Array(cells);
  // The land the water wears away, and its streams (washing.ts); and which cells something standing on them holds.
  const washing = createWashing(size, height, natural, valley, open);
  const holdfast = new Uint8Array(cells);
  // How far each cell's middle lies from the nearest standing water.
  const fromPools = new Float32Array(cells);
  let pools: WaterBody[] = [];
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
  const reach = size > MEADOW_SIZE ? { min: MEADOW_SIZE / 2, max: size - MEADOW_SIZE / 2 } : { min: 0, max: size };
  let focus = { x: size / 2, y: size / 2 };
  let live: Area = { minX: 0, minY: 0, maxX: size, maxY: size };
  // Which chunks of the map are made, and this forest's own heights and waves, which they are made from.
  const chunks = Math.ceil(size / CHUNK);
  const made = new Uint8Array(chunks * chunks);
  let seeded = seed;
  let heights: (cell: number) => number;
  let waves: number[] = [];
  let places: (Place & { greened: number })[] = [];
  let place = placeRound(size / 2, size / 2);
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
  // How long the ground has been soaking in rain left on, in seconds (water.ts).
  let soaking = 0;
  // What share of the living land, out of the river's channel, stands under water, as last looked at.
  let flooded = 0;
  let greened = 0;
  // The whole map's weather: each time it was switched, oldest first, the last of them the weather now; and the tick each
  // cell last lived.
  let skies: { from: number; weather: Weather }[] = [];
  // Natural weather has a random stream of its own, so neither planting nor walking changes when its rain comes.
  let weatherCycle = createWeatherCycle(mulberry32(seed ^ 0xc2b2ae35));
  const livedAt = new Int32Array(cells);
  // The cells come to live that are still to be brought on, and to which tick.
  let behind: { cells: readonly number[]; to: number } = { cells: [], to: 0 };

  let random = mulberry32(seed);
  // What the green grows by itself is drawn from a stream of its own, so it never shifts where the meadow's seed falls.
  let grow = mulberry32(seed ^ 0x9e3779b9);
  // And where flowers open, from another.
  let blossom = mulberry32(seed ^ 0x85ebca6b);
  // And the lilies, from another.
  const lilies = createLilies(
    {
      size,
      *cells() {
        for (let y = live.minY; y < live.maxY; y += 1) for (let x = live.minX; x < live.maxX; x += 1) yield y * size + x;
      },
      lives,
      wet: (cell) => stands(cell),
      still: (cell) => lingers[cell] === 2,
      swamp,
    },
    mulberry32(seed ^ 0x27d4eb2f),
  );
  reset(seed);

  // A fresh meadow is patchy: soft waves of wetter and drier, sunnier and shadier ground, the grass part-grown in
  // each, all drawn from the seed, its ground mostly dirt, green in a few of its wetter hollows but brown in the dirt
  // patches. Nothing grows in it yet: no plant, no puddle or cracked ground.
  function reset(fresh: number): void {
    seeded = fresh;
    skies = [{ from: 0, weather: "clear" }];
    weatherCycle = createWeatherCycle(mulberry32(fresh ^ 0xc2b2ae35));
    ticks = 0;
    soaking = flooded = 0;
    behind = { cells: [], to: 0 };
    patch = undefined;
    random = mulberry32(fresh);
    grow = mulberry32(fresh ^ 0x9e3779b9);
    blossom = mulberry32(fresh ^ 0x85ebca6b);
    lilies.reset(mulberry32(fresh ^ 0x27d4eb2f));
    for (const column of [stood, swamp, lasted, lingers, slow, puddle, cracked, dry, desert, wetEarth, recovery, livedAt, without, fleeting, stoodOver, wetFor, dryFor, open, fed, washed, lushFor, made, ground, grass, water, restWater, sun, height, natural]) column.fill(0);
    waves = Array.from({ length: 9 }, () => random() * Math.PI * 2);
    river = rivered ? createRiver(fresh, size) : undefined;
    riverLevel = sandy ? 0 : RIVER_OPENS;
    valley.fill(0);
    washing.reset(river);
    heights = naturalHeights(fresh, size, river);
    // The land she starts on, whole, from the meadow's own stream; then the rest of what lives round there.
    const from = Math.max(0, (size - MEADOW_SIZE) / 2);
    for (let y = from; y < size - from; y += 1) for (let x = from; x < size - from; x += 1) make(x, y, random);
    for (let j = 0; j < chunks; j += 1) for (let i = 0; i < chunks; i += 1) if (Math.min(i, j) * CHUNK >= from && Math.max(i, j) * CHUNK < size - from) made[j * chunks + i] = 1;
    // And green where she starts, in the middle: one greening's worth, to begin from. In a desert her opening dance brings it.
    if (!sandy) green(size / 2, size / 2, GREEN_RADIUS, GREEN_FULL);
    tries = 0;
    blossoms = 0;
    flowerCount = 0;
    flow.clear();
    focus = { x: size / 2, y: size / 2 };
    place = placeRound(focus.x, focus.y);
    place.kept = true;
    places = [place];
    moveTo(liveRound(focus.x, focus.y));
    landChanges += 1;
    burrows.length = 0;
    greened = 0;
    flowers.rebuild(0, flowerX, flowerY);
    changes += 1;
  }

  // Makes the cell at (x, y) as this forest's seed has it, its own small unevenness drawn from `draw`.
  function make(x: number, y: number, draw: () => number): void {
    const cell = y * size + x;
    const from = Math.max(0, (size - MEADOW_SIZE) / 2);
    const wave = (a: number, b: number, c: number): number =>
      (Math.sin((x - from) * 0.31 + waves[a]!) + Math.sin((y - from) * 0.27 + waves[b]!) + Math.sin((x - y) * 0.19 + waves[c]!)) / 3;
    const wet = wave(0, 1, 2);
    const green = Math.min(1 - (1 - DIRT_GROUND) * dirtCell(x - size / 2, y - size / 2), smooth((wet - GREEN_START) / 0.15));
    ground[cell] = DIRT_GROUND + (1 - DIRT_GROUND) * green;
    grassHealth[cell] = sandy ? 0 : 1;
    water[cell] = 0.5 + 0.25 * wet + (draw() - 0.5) * 0.04;
    restWater[cell] = water[cell]!;
    sun[cell] = 0.6 + 0.2 * wave(3, 4, 5) + (draw() - 0.5) * 0.04;
    const grown = 0.65 + 0.35 * wave(6, 7, 8) + (draw() - 0.5) * 0.1;
    grass[cell] = Math.max(GRASS_FLOOR, capacity(cell) * Math.min(1, grown));
    natural[cell] = height[cell] = heights(cell);
    if (sandy) {
      [ground[cell], grass[cell], water[cell]] = [0, GRASS_FLOOR, 0];
      [without[cell], dryFor[cell], cracked[cell]] = [DESERT_SECONDS, CRACK_AFTER, 1];
      recovery[cell] = RECOVERING;
      drynessOf(cell);
    }
    if (river === undefined) return;
    const near = river.near(x + 0.5, y + 0.5);
    const off = near.away - near.half;
    washing.make(x, y, near);
    valley[cell] = off < 0 ? 2 : off < VALLEY / 2 ? 1 : off < DRAINS_REACH ? 3 : 0;
    if (off < 0) {
      [ground[cell], grass[cell]] = [0, GRASS_FLOOR];
      slow[cell] = river.slow(x + 0.5, y + 0.5) ? 1 : 0;
    }
    else if (off < BANKS_REACH && !sandy) {
      ground[cell] = Math.max(ground[cell]!, BANKS_GREEN * (1 - smooth(off / BANKS_REACH)));
      grass[cell] = Math.max(grass[cell]!, capacity(cell) * Math.min(1, grown + 0.2));
    }
  }

  // Makes whatever is not made yet of the chunks reaching into these cells, `most` of them at once.
  function makeNear({ minX, minY, maxX, maxY }: Area, most = Infinity): void {
    for (let j = Math.max(0, Math.floor(minY / CHUNK)); j * CHUNK < Math.min(size, maxY); j += 1) {
      for (let i = Math.max(0, Math.floor(minX / CHUNK)); i * CHUNK < Math.min(size, maxX); i += 1) {
        if (made[j * chunks + i] === 1) continue;
        if (most <= 0) return;
        most -= 1;
        made[j * chunks + i] = 1;
        const draw = mulberry32(seeded ^ Math.imul(i + 1, 0x1f123bb5) ^ Math.imul(j + 1, 0x05491333));
        for (let y = j * CHUNK; y < Math.min(size, (j + 1) * CHUNK); y += 1) for (let x = i * CHUNK; x < Math.min(size, (i + 1) * CHUNK); x += 1) make(x, y, draw);
      }
    }
  }

  // The cells that live while she is at (x, y).
  function liveRound(x: number, y: number): Area {
    if (size <= MEADOW_SIZE) return { minX: 0, minY: 0, maxX: size, maxY: size };
    const from = (at: number): number => Math.min(size - MEADOW_SIZE, Math.max(0, Math.round((at - MEADOW_SIZE / 2) / LIVE_STEP) * LIVE_STEP));
    const [minX, minY] = [from(x), from(y)];
    return { minX, minY, maxX: minX + MEADOW_SIZE, maxY: minY + MEADOW_SIZE };
  }

  function moveTo(area: Area): void {
    bringOn(Infinity);
    const [was, stands] = [live, standing()];
    for (let y = was.minY; y < was.maxY; y += 1) livedAt.fill(ticks, y * size + was.minX, y * size + was.maxX);
    live = area;
    makeNear(area);
    flow.within(area);
    channelRound(area);
    const come: number[] = [];
    if (ticks > 0) for (let y = area.minY; y < area.maxY; y += 1) for (let x = area.minX; x < area.maxX; x += 1) if (livedAt[y * size + x]! < ticks) come.push(y * size + x);
    if (come.length > 0) pour(come, stands);
    rewater();
    behind = { cells: come, to: ticks };
    // Come from afar at once, she sees all of it.
    if (come.length > MEADOW_SIZE ** 2 / 2) bringOn(Infinity);
  }

  // Brings on the next `most` of the cells that have come to live and are still as they last lived.
  function bringOn(most: number): void {
    if (behind.cells.length === 0) return;
    const { cells: come, to } = behind;
    behind = { cells: come.slice(most), to };
    catchUp(come.slice(0, most), to);
  }

  // How deep the rain has left water standing on the land that lives, all of it evened out.
  function standing(): number {
    let [sum, many] = [0, 0];
    // But for the river's own and the land it drains, and only on land level enough to hold any.
    for (let y = Math.max(live.minY, FOOTHILLS); y < live.maxY; y += 1) for (let x = live.minX; x < live.maxX; x += 1) if (valley[y * size + x] === 0) [sum, many] = [sum + flow.depth[y * size + x]!, many + 1];
    return many === 0 ? 0 : sum / many;
  }

  // The weather between two ticks: how many seconds of it rained, and how many the sun was drying the land's water.
  function weathered(from: number, to: number): { rained: number; dried: number } {
    let [rained, dried] = [0, 0];
    for (let k = skies.length - 1; k >= 0; k -= 1) {
      const sky = skies[k]!;
      const [start, end] = [Math.max(from, sky.from), Math.min(to, skies[k + 1]?.from ?? to)];
      if (end > start && sky.weather === "rain") rained += end - start;
      // The first of the skies is no rain's end, but the sun the forest started in.
      else if (end > start) dried += Math.max(0, end - Math.max(start, k === 0 ? 0 : sky.from + DRY_HOLDS / TICK_SECONDS));
      if (sky.from <= from) break;
    }
    return { rained: rained * TICK_SECONDS, dried: dried * TICK_SECONDS };
  }

  // How long the sun has been out since it last rained, in seconds, at this tick: no end of it if it never has.
  function sunFor(at = ticks): number {
    const k = skies.findLastIndex((sky) => sky.from <= at);
    return k <= 0 ? Infinity : skies[k]!.weather === "rain" ? 0 : (at - skies[k]!.from) * TICK_SECONDS;
  }

  // Leaves on these cells, just come to live, the water the weather since they last did would have: what stood there, dried,
  // and where it has rained since as much as stands on the rest of the land, lying level in their hollows.
  function pour(come: readonly number[], stands: number): void {
    const { minX, minY, maxX, maxY } = live;
    // Each cell's height over the long slope, or it would all lie at the low side.
    const over = (cell: number): number => height[cell]! - (rivered ? slopeAt(size, Math.floor(cell / size) + 0.5) : 0);
    const levels = new Map<number, number>();
    const level = (x: number, y: number): number => {
      const [left, top] = [Math.floor(x / CATCH_TILE) * CATCH_TILE, Math.floor(y / CATCH_TILE) * CATCH_TILE];
      const known = levels.get(top * size + left);
      if (known !== undefined) return known;
      const round: number[] = [];
      for (let j = Math.max(minY, top - CATCH_ROUND); j < Math.min(maxY, top + CATCH_TILE + CATCH_ROUND); j += 1) {
        for (let i = Math.max(minX, left - CATCH_ROUND); i < Math.min(maxX, left + CATCH_TILE + CATCH_ROUND); i += 1) round.push(over(j * size + i));
      }
      round.sort((a, b) => a - b);
      // The lowest cells filled one after another till they hold it all.
      let [under, sum] = [1, round[0]!];
      const holds = stands * round.length;
      while (under < round.length && round[under]! * under - sum < holds) sum += round[under++]!;
      const found = (sum + holds) / under;
      levels.set(top * size + left, found);
      return found;
    };
    for (const cell of come) {
      if (valley[cell] === 2 || washing.bed[cell] === 1) continue;
      const { rained, dried } = weathered(livedAt[cell]!, ticks);
      let deep = Math.max(0, flow.depth[cell]! - POOL_DRYING * dried);
      if (deep > POOL_KEEPS) deep = POOL_KEEPS + (deep - POOL_KEEPS) * Math.exp(-FLOOD_SINKS * dried);
      // Off the mountains, and off the river's valley floor, it runs.
      if (landWater && rained > 0 && stands > 0 && valley[cell] !== 1 && (!rivered || cell >= FOOTHILLS * size)) deep = Math.max(deep, level(cell % size, Math.floor(cell / size)) - over(cell));
      flow.depth[cell] = deep;
      open[cell] = deep > OPEN_ABOVE ? 1 : deep < OPEN_BELOW ? 0 : open[cell]!;
    }
  }

  // Finds the river's channel and the streams' beds among these cells, and holds them at their levels.
  function channelRound({ minX, minY, maxX, maxY }: Area): void {
    if (river === undefined) return;
    const found: number[] = [];
    for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) if (valley[y * size + x] === 2 || washing.bed[y * size + x] === 1) found.push(y * size + x);
    riverCells = Int32Array.from(found);
    riverFrom = Float32Array.from(found, (cell) => river!.surface(river!.near((cell % size) + 0.5, Math.floor(cell / size) + 0.5).at, 0));
    riverDepths = new Float32Array(found.length);
    holdRiver();
    for (const cell of found) open[cell] = flow.depth[cell]! >= OPEN_BELOW ? 1 : 0;
  }

  // Holds the river's water at its level, over its bed as the land now lies.
  function holdRiver(): void {
    if (river === undefined) return;
    const risen = river.surface(0, riverLevel) - river.surface(0, 0);
    for (let k = 0; k < riverCells.length; k += 1) {
      const cell = riverCells[k]!;
      riverDepths[k] = Math.max(0, (valley[cell] === 2 ? riverFrom[k]! + risen : washing.surface(cell, riverLevel)) - height[cell]!);
    }
    flow.hold(riverCells, riverDepths);
  }

  // Brings these cells and the plants on them on from when they last lived to this tick.
  function catchUp(come: readonly number[], now: number): void {
    let first = now;
    for (const cell of come) first = Math.min(first, livedAt[cell]!);
    first = Math.max(first, now - CATCH_MOST / TICK_SECONDS);
    const rains = weathered(first, now).rained > 0;
    let fallen = 0;
    const coming = new Set(come);
    const plants: number[] = [];
    for (let flower = 0; flower < flowerCount; flower += 1) if (lives(flowerX[flower]!, flowerY[flower]!) && coming.has(cellAt(flowerX[flower]!, flowerY[flower]!))) plants.push(flower);
    for (let to = now, from = first; from < now; from = to) {
      to = Math.min(now, from + CATCH_STEP / TICK_SECONDS);
      const seconds = (to - from) * TICK_SECONDS;
      const rained = weathered(from, to).rained / seconds;
      const sunny = sunFor((from + to) / 2);
      // Water the rain left there since fed the land only once enough had fallen to pool.
      fallen += rained * seconds;
      const pooled = !rains || fallen >= POOLS_AFTER;
      for (const cell of come) for (const near of [cell, cell - 1, cell + 1, cell - size, cell + size]) before[near] = ground[near]!;
      for (const cell of come) if (livedAt[cell]! < to) age(cell, seconds, rained, sunny, pooled ? fed[cell]! : 0, before, pooled);
      for (const flower of plants) if (livedAt[cellAt(flowerX[flower]!, flowerY[flower]!)]! < to) grew(flower, seconds, rained < 1 && sunny >= DRY_HOLDS, pooled);
    }
  }

  // The water wears the land in its path (washing.ts): never where a tree, a rock, a burrow or any still thing stands.
  function wash(): void {
    const { minX, minY, maxX, maxY } = live;
    for (let y = minY; y < maxY; y += 1) holdfast.fill(0, y * size + minX, y * size + maxX);
    const hold = (x: number, y: number, radius: number): void => {
      if (lives(x, y)) disc(x, y, radius + HOLDS_ROUND, (cell) => (holdfast[cell] = 1));
    };
    for (const { x, y, radius } of still) hold(x, y, radius);
    for (const { x, y, radius } of burrows) hold(x, y, radius);
    for (let flower = 0; flower < flowerCount; flower += 1) if (flowerKind[flower] === TREE) hold(flowerX[flower]!, flowerY[flower]!, PLANT_SPREAD[TREE]);
    const { worn, moved } = washing.wear(live, WASH_LOOK * TICK_SECONDS, riverLevel, holdfast);
    if (worn) landChanges += 1;
    if (!moved) return;
    channelRound(live);
    rewater();
  }

  function placeRound(x: number, y: number): Place & { greened: number } {
    const half = Math.min(GLADE_HALF, size / 2);
    return { x, y, minX: x - half, minY: y - half, maxX: x + half, maxY: y + half, greened: 0, kept: false };
  }

  function follow(x: number, y: number): void {
    const keep = (at: number): number => Math.min(reach.max, Math.max(reach.min, at));
    focus = { x: keep(x), y: keep(y) };
    if (size <= MEADOW_SIZE) return;
    bringOn(CATCH_A_TIME);
    const area = liveRound(focus.x, focus.y);
    if (area.minX !== live.minX || area.minY !== live.minY) moveTo(area);
    // A little of what she may come to next, so that it is ready.
    else makeNear({ minX: live.minX - CHUNK, minY: live.minY - CHUNK, maxX: live.maxX + CHUNK, maxY: live.maxY + CHUNK }, 1);
    const off = (at: Place): number => Math.max(Math.abs(at.x - focus.x), Math.abs(at.y - focus.y));
    if (off(place) <= GLADE_HALF) return;
    places = places.filter((at) => at.kept || at.greened > 0);
    let nearest: (Place & { greened: number }) | undefined;
    for (const at of places) if (off(at) <= GLADE_HALF && (nearest === undefined || off(at) < off(nearest))) nearest = at;
    place = nearest ?? placeRound(Math.round(focus.x), Math.round(focus.y));
    if (nearest === undefined) places.push(place);
  }

  // Whether (x, y) is among the living cells.
  function lives(x: number, y: number): boolean {
    return x >= live.minX && y >= live.minY && x < live.maxX && y < live.maxY;
  }

  // Greens a disc this wide, all lush out to `full`.
  function green(x: number, y: number, radius: number, full: number): void {
    disc(x, y, radius, (cell, share) => {
      const away = (1 - share) * 2 * radius;
      ground[cell] = Math.max(ground[cell]!, Math.min(1, (radius - away) / (radius - full)));
      water[cell] = Math.max(water[cell]!, restWater[cell]!);
      without[cell] = dry[cell] = desert[cell] = cracked[cell] = dryFor[cell] = fleeting[cell] = 0;
      recovery[cell] = wetEarth[cell] = 0;
      grassHealth[cell] = 1;
      grass[cell] = Math.max(grass[cell]!, capacity(cell));
    });
  }

  // Greens the patch she stands in to its first stage, and mends its grass for this many seconds of her work; how many of its
  // cells she had never stood over.
  function greenPatch(seconds: number): number {
    if (patch === undefined) return 0;
    const { x, y, radius, before: was } = patch;
    patch.before = radius;
    // Before a forest's first rain its drought is as old as it is: what her opening woke is no old drought.
    const drought = Math.min(sunFor(), ticks * TICK_SECONDS) >= DRY_AFTER;
    let fresh = 0;
    disc(x, y, radius, (cell, amount) => {
      if (open[cell] === 1 || valley[cell] === 2) return;
      recovery[cell] = wetEarth[cell] = 0;
      // All of it to a cell from the edge, then less and less.
      const inside = (amount - 0.5) * 2 * radius;
      const share = Math.min(1, inside);
      if ((desert[cell]! > 0 || drought) && fleeting[cell] === 0) fleeting[cell] = without[cell]!;
      water[cell] = Math.max(water[cell]!, restWater[cell]! * share);
      // Greened, and its grass grown, once as the patch reaches it: what the rabbits then eat comes back only as her work mends it.
      grassHealth[cell] = Math.min(1, grassHealth[cell]! + HER_MENDS * share * seconds);
      if (share > inside - (radius - was) || fleeting[cell]! > DESERT_AFTER) {
        grassHealth[cell] = Math.max(grassHealth[cell]!, share);
        ground[cell] = Math.max(ground[cell]!, FIRST_GREEN * share);
        grass[cell] = Math.max(grass[cell]!, capacity(cell) * share);
      }
      without[cell] = Math.min(without[cell]!, DESERT_SECONDS * (1 - share));
      drynessOf(cell);
      if (cracked[cell] === 1 && share > 0.5) cracked[cell] = dryFor[cell] = 0;
      if (stoodOver[cell] !== 1) fresh += 1;
      stoodOver[cell] = 1;
    });
    return fresh;
  }

  // Her green on desert this many seconds after she left it, a step on: back toward the desert it was. (Where she still
  // stands, greenPatch makes it up again each tick.)
  function fade(cell: number, seconds: number): void {
    const [was, share] = [fleeting[cell]!, seconds / FADE_SECONDS];
    without[cell] = Math.min(was, without[cell]! + was * share);
    if (without[cell]! > was * FADE_YELLOWS) {
      ground[cell] = Math.max(0, ground[cell]! - (FIRST_GREEN * share) / (1 - FADE_YELLOWS));
      grass[cell] = Math.max(GRASS_FLOOR, grass[cell]! - ((GRASS_MOST - GRASS_FLOOR) * share) / (1 - FADE_YELLOWS));
      grassHealth[cell] = Math.max(0, grassHealth[cell]! - share / (1 - FADE_YELLOWS));
    }
    water[cell] = restWater[cell]! * (1 - without[cell]! / was);
    lushFor[cell] = wetFor[cell] = dryFor[cell] = 0;
    drynessOf(cell);
    if (without[cell] === was && ground[cell] === 0) {
      fleeting[cell] = 0;
      recovery[cell] = RECOVERING;
      wetEarth[cell] = 0;
    }
  }

  // How pale and how sandy a cell is, from how long it has gone without water.
  function drynessOf(cell: number): void {
    dry[cell] = Math.min(1, Math.max(0, (without[cell]! - DRY_FROM) / (DRY_AFTER - DRY_FROM)));
    desert[cell] = Math.max(0, (without[cell]! - DESERT_AFTER) / (DESERT_SECONDS - DESERT_AFTER));
  }

  // Counts this many cells she has greened round (x, y) toward the place she is in; the first she greens in a new place is
  // its middle.
  function countGreened(x: number, y: number, many: number): void {
    if (many === 0) return;
    greened += many;
    if (!place.kept && place.greened === 0 && Math.max(Math.abs(x - focus.x), Math.abs(y - focus.y)) <= GLADE_HALF) {
      places = places.filter((at) => at !== place);
      place = placeRound(Math.round(Math.min(reach.max, Math.max(reach.min, x))), Math.round(Math.min(reach.max, Math.max(reach.min, y))));
      places.push(place);
    }
    place.greened += many;
  }

  function fits(x: number, y: number, radius: number, plants = true): boolean {
    if (x - radius < 0 || y - radius < 0 || x + radius > size || y + radius > size) return false;
    // Nothing goes in the river's bed, dry or not.
    if (wetWithin(x, y, radius) || river?.bed(x, y, radius) === true || washing.bed[cellAt(x, y)] === 1 || valley[cellAt(x, y)] === 2) return false;
    for (const thing of still) if (Math.abs(thing.x - x) < thing.radius + radius && Math.hypot(thing.x - x, thing.y - y) < thing.radius + radius) return false;
    for (const burrow of burrows) if (Math.hypot(burrow.x - x, burrow.y - y) < burrow.radius + radius) return false;
    if (!plants) return true;
    let free = true;
    flowers.query(x, y, radius + PLANT_SPREAD[TREE], (flower) => {
      if (Math.hypot(flowerX[flower]! - x, flowerY[flower]! - y) < radius + PLANT_SPREAD[flowerKind[flower] as PlantKind]) free = false;
    });
    return free;
  }

  // Rings outward from (x, y), nearest first, each point round a ring in turn: the first that fits.
  function room(x: number, y: number, radius: number, plants = true): { x: number; y: number } | undefined {
    if (fits(x, y, radius, plants)) return { x, y };
    for (let away = ROOM_STEP; away <= ROOM_REACH + 1e-9; away += ROOM_STEP) {
      const around = Math.ceil((2 * Math.PI * away) / ROOM_STEP);
      for (let k = 0; k < around; k += 1) {
        const turn = (k / around) * 2 * Math.PI;
        const [px, py] = [x + Math.cos(turn) * away, y + Math.sin(turn) * away];
        if (fits(px, py, radius, plants)) return { x: px, y: py };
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
    return GRASS_FLOOR + grassHealth[cell]! * allows(cell);
  }

  // How much grass over the floor a cell's ground, water and sun let it hold at full health.
  function allows(cell: number): number {
    if (open[cell] === 1) return 0;
    return (GRASS_MOST - GRASS_FLOOR) * Math.min(1, ground[cell]! / BROWNING) * suits(water[cell]!, WATER_IDEAL, WATER_SPAN) * suits(sun[cell]!, SUN_IDEAL, SUN_SPAN);
  }

  function cellAt(x: number, y: number): number {
    return Math.floor(y) * size + Math.floor(x);
  }

  // A cell's life for this many seconds, of which it rained this share (0 to 1), with the sun out for `sunny` seconds since it
  // last rained; fed by water standing near it toward `feeding`; and greening from how green the ground round it was `from`.
  // Open water stands on it only if it has `pooled` by then.
  function age(cell: number, seconds: number, rained: number, sunny: number, feeding: number, from: Float32Array, pooled = true): void {
    const under = open[cell] === 1 && pooled;
    stood[cell] = Math.min(SWAMP_SECONDS, Math.max(0, stood[cell]! + (lingers[cell]! > 0 && pooled ? seconds : -seconds)));
    washing.rooted(cell, ground[cell]! >= GREEN_GROUND, seconds);
    lasted[cell] = pooled && stands(cell) && washing.bed[cell] === 0 ? Math.min(LASTS_AFTER, lasted[cell]! + seconds) : 0;
    swamp[cell] = Math.max(0, (stood[cell]! - SWAMP_AFTER) / (SWAMP_SECONDS - SWAMP_AFTER));
    if (under || puddle[cell] === 1) washed[cell] = Math.min(1, washed[cell]! + HEALTH_LOSS * seconds);
    else if (washed[cell]! > 0 && washed[cell]! < 1) washed[cell] = Math.max(0, washed[cell]! - HEALTH_GAIN * seconds);
    if (under) {
      if (desert[cell]! > 0) recovery[cell] = RECOVERING;
      else if (ground[cell]! > 0 && ground[cell]! - HEALTH_LOSS * seconds <= 0) recovery[cell] = FLOOD_RECOVERING;
      water[cell] = FED_WATER;
      ground[cell] = Math.max(0, ground[cell]! - HEALTH_LOSS * seconds);
      grass[cell] = Math.max(GRASS_FLOOR, grass[cell]! - (GRASS_MOST - GRASS_FLOOR) * HEALTH_LOSS * seconds);
      puddle[cell] = cracked[cell] = 0;
      wetFor[cell] = dryFor[cell] = lushFor[cell] = without[cell] = dry[cell] = desert[cell] = fleeting[cell] = wetEarth[cell] = 0;
      return;
    }
    // Rain on her green, or water standing by it, and it lasts; on desert without either it fades.
    if (fleeting[cell]! > 0) {
      if (rained === 0 && feeding === 0 && fleeting[cell]! > DESERT_AFTER) return fade(cell, seconds);
      if (rained > 0 || feeding > 0) fleeting[cell] = 0;
    }
    const toward = (share: number): number => (seconds > 1 ? 1 - Math.exp(-share * seconds) : share * seconds);
    const rest = restWater[cell]!;
    const soaked = RAIN_WET + (rest - 0.5) * RAIN_LEAN;
    if (rained > 0 && water[cell]! < soaked) water[cell] = water[cell]! + (soaked - water[cell]!) * toward(RAIN_SOAK * rained);
    // Nothing dries while it rains, nor till the sun has been out a while.
    const drier = rained < 1 && sunny >= DRY_HOLDS;
    const gone = without[cell]!;
    // By the water it never goes without; further from it the sun pales it, but no more than that while the water feeds it.
    const most = feeding > 0 ? DRY_AFTER * Math.min(1, (FED_PALES * (FED_WATER - feeding)) / (FED_WATER - GROUND_DRY)) : DESERT_SECONDS;
    if (!drying) without[cell] = 0;
    // Her green in a drought: the drought goes on under it, and the ground pales back to what it had come to.
    else if (fleeting[cell]! > 0) {
      const under = fleeting[cell]! + (1.5 - rest) * seconds;
      without[cell] = Math.min(under, gone + (under * seconds) / FADE_SECONDS);
      fleeting[cell] = without[cell] === under ? 0 : under;
    }
    else if (rained > 0) without[cell] = Math.max(0, gone - rained * RAIN_MENDS * seconds);
    else if (gone > most) without[cell] = Math.max(most, gone - FED_MENDS * seconds);
    else if (drier || gone < DRY_FROM) without[cell] = Math.min(most, drier ? DESERT_SECONDS : DRY_FROM, gone + (1.5 - rest) * seconds);
    drynessOf(cell);
    const rests = restsAt(rest, without[cell]!);
    if (feeding > 0) {
      if (water[cell]! < feeding) water[cell] = water[cell]! + (feeding - water[cell]!) * toward(FEED_RATE);
      ground[cell] = Math.min(1, ground[cell]! + WATER_GREENING * ((feeding - GROUND_DRY) / (FED_WATER - GROUND_DRY)) * seconds);
    }
    const wet = water[cell]!;
    if (wet < rests || drier) water[cell] = wet + (rests - wet) * toward(rests < rest && wet > rests ? DRIES_AT : WATER_SETTLE);
    wetFor[cell] = wet > PUDDLE_ABOVE ? wetFor[cell]! + seconds : 0;
    dryFor[cell] = wet < CRACK_BELOW ? dryFor[cell]! + seconds : 0;
    // Sand going back to earth darkens first. Once the sand has nearly gone, wet earth lies bare for a while; the first
    // green then washes over it, and lush ground follows. Ordinary dirt has recovery 0 and keeps the old rule below.
    // A flood's edge beside lasting open water greens from that water as it always did; a drained flood in the rain,
    // and every desert, goes through mud first.
    if (recovery[cell] === FLOOD_RECOVERING && feeding > 0 && rained === 0) recovery[cell] = 0;
    if (desert[cell]! > 0 && ground[cell]! < GREEN_GROUND) recovery[cell] = RECOVERING;
    if (recovery[cell] !== 0 && drier && wet < GROUND_DRY && ground[cell]! < GREEN_GROUND) {
      recovery[cell] = RECOVERING;
      wetEarth[cell] = 0;
    }
    if (recovery[cell] !== 0 && desert[cell]! >= SAND_LEFT && (rained > 0 || feeding > 0)) wetEarth[cell] = Math.max(wetEarth[cell]!, 1 - desert[cell]!);
    if (recovery[cell] !== 0 && (rained > 0 || feeding > 0 || wet > GROUND_WET) && desert[cell]! < SAND_LEFT) {
      recovery[cell] = Math.max(0, recovery[cell]!) + seconds;
      const recovered = recovery[cell]!;
      if (recovered <= MUD_SECONDS) {
        wetEarth[cell] = 1;
      } else if (recovered <= MUD_SECONDS + FIRST_GREEN_SECONDS) {
        ground[cell] = Math.min(FIRST_GREEN, ground[cell]! + (FIRST_GREEN / FIRST_GREEN_SECONDS) * seconds);
        wetEarth[cell] = Math.max(0, 1 - ground[cell]! / GREEN_GROUND);
      } else {
        ground[cell] = Math.min(1, ground[cell]! + ((1 - FIRST_GREEN) / RECOVERY_LUSH_SECONDS) * seconds);
        wetEarth[cell] = 0;
        if (ground[cell] === 1) recovery[cell] = 0;
      }
    } else if (wet < GROUND_DRY) {
      // Where she has stood, or woken it, her green holds till the drought's warning.
      if (drier && (stoodOver[cell] === 0 || without[cell]! > DRY_AFTER)) ground[cell] = Math.max(0, ground[cell]! - GROUND_FADE * (GROUND_DRY - wet) * seconds);
    } else if (wet > GROUND_WET && recovery[cell] === 0 && ground[cell]! < 1) {
      const near = (greenFrom(from, cell, -1, 0) + greenFrom(from, cell, 1, 0) + greenFrom(from, cell, 0, -1) + greenFrom(from, cell, 0, 1)) / 4;
      const wetness = Math.min(1, (wet - GROUND_WET) / SPREAD_WETTER);
      ground[cell] = Math.min(1, ground[cell]! + (1 - ground[cell]!) * toward(GROUND_SPREAD * wetness * near));
    }
    if (wetFor[cell]! >= PUDDLE_AFTER) puddle[cell] = 1;
    else if (wet < PUDDLE_GONE) puddle[cell] = 0;
    if (dryFor[cell]! >= CRACK_AFTER) cracked[cell] = 1;
    else if (wet > CRACK_GONE) cracked[cell] = 0;

    // Nothing greens in the river's bed.
    if (valley[cell] === 2) ground[cell] = 0;
    // What pulls the grass's health up, and what pushes it down.
    let turns = feeding > 0 ? WATER_MENDS * ((feeding - GROUND_DRY) / (FED_WATER - GROUND_DRY)) : 0;
    if (rained > 0 || sunny < WET_AFTER) turns += RAIN_MENDS_GRASS;
    else if (feeding === 0 && drier) turns -= SUN_WEARS * dry[cell]! * (sun[cell]! / SUN_IDEAL) + THIRST_WEARS * Math.max(0, GROUND_DRY - wet);
    grassHealth[cell] = Math.min(1, Math.max(0, grassHealth[cell]! + turns * seconds));
    const now = grass[cell]!;
    const held = capacity(cell);
    const next = now < held ? (seconds > 1 ? held / (1 + (held / now - 1) * Math.exp(-GRASS_GROWTH * seconds)) : now + GRASS_GROWTH * seconds * now * (1 - now / held)) : now - (now - held) * toward(GRASS_DIEBACK);
    grass[cell] = Math.max(GRASS_FLOOR, next);
    if (recovery[cell] !== 0 && ground[cell]! < FIRST_GREEN) {
      grassHealth[cell] = 0;
      grass[cell] = GRASS_FLOOR;
      lushFor[cell] = 0;
    } else lushFor[cell] = ground[cell]! >= LUSH_GROUND && grassHealth[cell]! >= LUSH_HEALTH ? lushFor[cell]! + seconds : 0;
  }

  // A plant's growth and health for this many seconds, by the cell it stands on, and whether the sun was drying the land and
  // its open water had pooled by then.
  function grew(flower: number, seconds: number, dries: boolean, pooled = true): void {
    const cell = cellAt(flowerX[flower]!, flowerY[flower]!);
    const drowns = flowerKind[flower] !== TREE && ((open[cell] === 1 && pooled) || puddle[cell] === 1);
    if (!drowns && within(water[cell]!, FLOWER_WATER_BAND) && within(sun[cell]!, FLOWER_SUN_BAND)) {
      flowerGrowth[flower] = Math.min(1, flowerGrowth[flower]! + seconds / GROWTH_SECONDS[flowerKind[flower] as PlantKind]);
    }
    const harmed = cracked[cell] === 1 ? WILTING : drowns ? DROWNING : HEALTHY;
    const thirsty = flowerKind[flower] === FLOWER && dries && without[cell]! > DRY_AFTER;
    if (flowerKind[flower] === FLOWER && desert[cell]! > 0) flowerHealth[flower] = 0;
    else if (harmed === HEALTHY && thirsty) {
      flowerHarm[flower] = WILTING;
      flowerHealth[flower] = Math.max(0, flowerHealth[flower]! - THIRST * seconds);
    } else if (harmed !== HEALTHY) {
      flowerHarm[flower] = harmed;
      flowerHealth[flower] = Math.max(0, flowerHealth[flower]! - HEALTH_LOSS * seconds);
    } else if (flowerHealth[flower]! > 0 && flowerHealth[flower]! < 1) {
      flowerHealth[flower] = Math.min(1, flowerHealth[flower]! + HEALTH_GAIN * seconds);
      if (flowerHealth[flower] === 1) flowerHarm[flower] = HEALTHY;
    }
    flowerPollen[flower] = flowerPollen[flower]! * Math.max(0, 1 - POLLEN_FADE * seconds);
  }

  function openBy(x: number, y: number): number {
    let opened = 0;
    const sow = (apart: number, most: number): void => {
      for (let away = DOOR_NEAR; away <= DOOR_FAR; away += 0.4) {
        // Each ring from a turn of its own, so they stand as if by chance.
        for (let k = 0; k < 12 && opened < most; k += 1) {
          const turn = k * 2.4 + away * 5;
          const [fx, fy] = [x + Math.cos(turn) * away, y + Math.sin(turn) * away];
          if (!onLand(fx, fy) || !fits(fx, fy, PLANT_SPREAD[FLOWER])) continue;
          const cell = cellAt(fx, fy);
          if (puddle[cell] === 1 || !within(Math.max(water[cell]!, restWater[cell]!), FLOWER_WATER_BAND) || !within(sun[cell]!, FLOWER_SUN_BAND)) continue;
          let crowded = false;
          flowers.query(fx, fy, apart, (plant) => {
            if (flowerKind[plant] === FLOWER) crowded = true;
          });
          if (crowded) continue;
          if (ground[cell]! < GREEN_GROUND || without[cell]! > DRY_FROM) {
            green(fx, fy, DOOR_GREEN, DOOR_GREEN / 2);
            disc(fx, fy, DOOR_GREEN, (near) => (stoodOver[near] ||= 2));
          }
          const flower = add(fx, fy, 0, FLOWER);
          if (flower < 0) continue;
          flowerGrowth[flower] = DOOR_GROWN;
          opened += 1;
        }
      }
    };
    sow(FLOWER_SPACING, DOOR_FLOWERS);
    if (opened === 0) sow(SPROUT_SPACING, 1);
    return opened;
  }

  // Records a sky change so land that has been out of sight still catches up with the same weather.
  function changeSky(weather: Weather): void {
    const now = skies.at(-1)!;
    if (now.weather === weather) return;
    // Switched back and forth within one tick, it never was the other.
    if (now.from === ticks && skies.length > 1) skies.pop();
    else skies.push({ from: ticks, weather });
    // Skies longer past than any land is brought on from are forgotten, but for the last before: whether it ever rained.
    while (skies.length > 3 && skies[2]!.from < ticks - CATCH_MOST / TICK_SECONDS) skies.splice(1, 1);
  }

  function tick(): void {
    if (weatherCycle.tick()) changeSky(weatherCycle.weather);
    bringOn(CATCH_A_TIME);
    const raining = skies.at(-1)!.weather === "rain";
    const sunny = sunFor();
    before.set(ground);
    // The water runs: the rain falls on it, and once the sun has been out a while dries it (water.ts).
    const dries = !raining && sunny >= DRY_HOLDS;
    // Her rain gathers in the river, and the sun lets it fall back (river.ts).
    const trickled = riverLevel < TRICKLE;
    if (raining && landWater) riverLevel = Math.min(1, riverLevel + TICK_SECONDS / RIVER_FILLS);
    else if (dries) riverLevel = Math.max(0, riverLevel - TICK_SECONDS / RIVER_EMPTIES);
    if (landWater) washing.run(TICK_SECONDS, raining, dries);
    if (rivered && ticks % WASH_LOOK === 0) wash();
    holdRiver();
    if (riverLevel < TRICKLE !== trickled) rewater();
    // Rain left on soaks the ground till its pools creep over the green, and the sun draws them back (water.ts).
    if (raining && flooded < CREEPS_MOST) soaking = Math.min(CREEPS_AFTER + CREEPS_OVER, soaking + TICK_SECONDS);
    else if (raining || dries) soaking = Math.max(0, soaking - CREEPS_BACK * TICK_SECONDS);
    const falls = landWater && raining ? RAIN_RATE * (1 + CREEPS_SHEDS * creep(soaking)) : 0;
    for (let step = 0; step < FLOW_STEPS; step += 1) flow.step(height, falls, dries ? POOL_DRYING : 0, raining ? RAIN_SINKING : dries ? FLOOD_SINKING : undefined);
    if (ticks % WATER_LOOK === 0) lookAtWater();
    for (let y = live.minY; y < live.maxY; y += 1) for (let x = live.minX; x < live.maxX; x += 1) age(y * size + x, TICK_SECONDS, raining ? 1 : 0, sunny, fed[y * size + x]!, before);
    greenPatch(TICK_SECONDS);
    if (ticks % TICK_HZ === 0) lilies.grow(ticks);
    for (let flower = 0; flower < flowerCount; flower += 1) if (lives(flowerX[flower]!, flowerY[flower]!)) grew(flower, TICK_SECONDS, dries);
    // Healthy blooms set seed, faster for their visits, and each set seed tries to sprout nearby.
    const blooms = flowerCount;
    [wild, grown, trees] = [0, 0, 0];
    for (let flower = 0; flower < blooms; flower += 1) {
      if (flowerSown[flower] === 1 || !lives(flowerX[flower]!, flowerY[flower]!)) continue;
      if (flowerKind[flower] === FLOWER) wild += 1;
      else if (flowerKind[flower] === TREE) trees += 1;
      else grown += 1;
    }
    for (let flower = 0; flower < blooms; flower += 1) {
      if (flowerKind[flower] !== FLOWER || stage(flower) !== BLOOM || harmed(flower) || !lives(flowerX[flower]!, flowerY[flower]!)) continue;
      flowerSeed[flower] = flowerSeed[flower]! + SEED_RATE * pollinationBoost(flowerPollen[flower]!) * TICK_SECONDS;
      if (flowerSeed[flower]! < 1) continue;
      flowerSeed[flower] = flowerSeed[flower]! - 1;
      const turn = random() * Math.PI * 2;
      const away = SPROUT_NEAR + random() * (SPROUT_FAR - SPROUT_NEAR);
      sprout(flowerX[flower]! + Math.cos(turn) * away, flowerY[flower]! + Math.sin(turn) * away);
    }
    // The lush green grows something by itself, now and then.
    const living = (live.maxX - live.minX) * (live.maxY - live.minY);
    const pick = (k: number): number => (live.minY + Math.floor(k / (live.maxX - live.minX))) * size + live.minX + (k % (live.maxX - live.minX));
    if (growing) for (tries += living * GROW_RATE * TICK_SECONDS; tries >= 1; tries -= 1) growAt(pick(Math.floor(grow() * living)));
    // And the lush grass flowers.
    if (flowering) for (blossoms += living * FLOWER_RATE * TICK_SECONDS; blossoms >= 1; blossoms -= 1) blossomAt(pick(Math.floor(blossom() * living)));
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

  // How green the ground at a step from the cell was then, past SPREAD_FROM, 0 to 1: what it spreads from.
  function greenFrom(from: Float32Array, cell: number, dx: number, dy: number): number {
    const [x, y] = [(cell % size) + dx, Math.floor(cell / size) + dy];
    // Under water there is no grass to spread, though its bed is not bare yet.
    if (x < 0 || y < 0 || x >= size || y >= size || open[y * size + x] === 1) return 0;
    return Math.max(0, (from[y * size + x]! - SPREAD_FROM) / (1 - SPREAD_FROM));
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
    if (grown >= GROWN_MOST || !onLand(x, y)) return;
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
    if (lushFor[cell]! < FLOWER_AFTER || without[cell]! > DRY_AFTER || grass[cell]! < FLOWER_GRASS || wild >= WILD_MOST) return;
    const [x, y] = [(cell % size) + 0.2 + where * 0.6, Math.floor(cell / size) + 0.2 + there * 0.6];
    if (!onLand(x, y)) return;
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
    if (wild >= WILD_MOST || !onLand(x, y)) return;
    const cell = cellAt(x, y);
    if (ground[cell]! < GREEN_GROUND || water[cell]! < SPREAD_WATER || !within(water[cell]!, FLOWER_WATER_BAND) || !within(sun[cell]!, FLOWER_SUN_BAND) || puddle[cell] === 1 || cracked[cell] === 1 || open[cell] === 1 || without[cell]! > DRY_AFTER) return;
    let crowded = false;
    flowers.query(x, y, SEEDLING_SPACING, (plant) => {
      if (flowerKind[plant] === FLOWER || Math.hypot(flowerX[plant]! - x, flowerY[plant]! - y) < SPROUT_SPACING) crowded = true;
    });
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

  // Lowers the land at the cell at (x, y), clear of every footprint by DIG_CLEAR (each plant's as it will be full grown).
  function lowerAt(x: number, y: number): boolean {
    if (!onMeadow(x, y)) return false;
    const [cx, cy] = [Math.floor(x) + 0.5, Math.floor(y) + 0.5];
    for (const thing of [...still, ...burrows]) if (Math.hypot(thing.x - cx, thing.y - cy) < DIG_CLEAR + thing.radius) return false;
    for (let flower = 0; flower < flowerCount; flower += 1) {
      if (Math.hypot(flowerX[flower]! - cx, flowerY[flower]! - cy) < DIG_CLEAR + PLANT_SPREAD[flowerKind[flower] as PlantKind]) return false;
    }
    if (!lower(height, natural, size, x, y)) return false;
    landChanges += 1;
    return true;
  }

  function raiseAt(x: number, y: number): boolean {
    if (!onMeadow(x, y) || !raise(height, natural, size, x, y)) return false;
    landChanges += 1;
    return true;
  }

  // Looks again at which cells stand under water, deeper than OPEN_ABOVE or, once open, still deeper than OPEN_BELOW
  // and where that has changed works out the water again.
  function lookAtWater(): void {
    let moved = false;
    let [land, under] = [0, 0];
    for (let y = live.minY; y < live.maxY; y += 1) for (let x = live.minX; x < live.maxX; x += 1) {
      const cell = y * size + x;
      const deep = flow.depth[cell]!;
      const wet = deep > OPEN_ABOVE ? 1 : deep < OPEN_BELOW ? 0 : valley[cell] === 2 ? 1 : open[cell]!;
      if (wet !== open[cell]) [open[cell], moved] = [wet, true];
      if (valley[cell] !== 2) [land, under] = [land + 1, under + wet];
    }
    flooded = under / land;
    if (moved) rewater();
  }

  // Works out the water again from the open cells: each a disc of standing water, and how the ground round all the water
  // is fed, by how far each cell lies from it (a two-pass chamfer distance over the cells, from the open cells' middles).
  function rewater(): void {
    pools = [];
    const { minX, minY, maxX, maxY } = live;
    for (let y = minY; y < maxY; y += 1) {
      for (let x = minX; x < maxX; x += 1) {
        const cell = y * size + x;
        fromPools[cell] = stands(cell) ? 0 : Infinity;
        if (open[cell] === 1) pools.push({ x: x + 0.5, y: y + 0.5, radius: POOL_CELL });
      }
    }
    // Where the water lingers, and the cells right by it.
    for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) lingers[y * size + x] = fromPools[y * size + x] === 0 && washing.bed[y * size + x] === 0 && (valley[y * size + x] !== 2 || slow[y * size + x] === 1) ? 2 : 0;
    for (let y = minY; y < maxY; y += 1) {
      for (let x = minX; x < maxX; x += 1) {
        if (lingers[y * size + x] !== 2) continue;
        for (let j = Math.max(minY, y - 1); j <= Math.min(maxY - 1, y + 1); j += 1) for (let i = Math.max(minX, x - 1); i <= Math.min(maxX - 1, x + 1); i += 1) if (lingers[j * size + i] === 0) lingers[j * size + i] = 1;
      }
    }
    if (pools.length > 0) chamfer(fromPools, size, live);
    for (let y = minY; y < maxY; y += 1) {
      for (let x = minX; x < maxX; x += 1) {
        const cell = y * size + x;
        const away = fromPools[cell]! - POOL_CELL;
        fed[cell] = away < FEED_REACH ? FED_WATER - (FED_WATER - GROUND_DRY) * (Math.max(0, away) / FEED_REACH) : 0;
      }
    }
    waterChanges += 1;
    changes += 1;
  }

  // Whether water stands on a cell: the river, nearly dry, is no water to live by, and feeds nothing.
  function stands(cell: number): boolean {
    return open[cell] === 1 && (valley[cell] !== 2 || riverLevel >= TRICKLE);
  }

  function stage(flower: number): FlowerStage {
    const growth = flowerGrowth[flower]!;
    return growth >= 1 ? BLOOM : growth >= BUD_AT ? BUD : SEEDLING;
  }

  return {
    size,
    get focus() {
      return focus;
    },
    reach,
    get live() {
      return live;
    },
    get place() {
      return place;
    },
    follow,
    ground,
    grass,
    grassHealth,
    water,
    sun,
    restWater,
    puddle,
    cracked,
    dry,
    desert,
    wetEarth,
    swamp,
    lasted,
    get lilies() {
      return lilies.all;
    },
    open,
    fed,
    washed,
    height,
    natural,
    get river() {
      return river;
    },
    get riverLevel() {
      return riverLevel;
    },
    slopeAt: (y) => (rivered ? slopeAt(size, y) : 0),
    heightAt: (x, y) => landAt(height, size, x, y),
    get landChanges() {
      return landChanges;
    },
    depth: flow.depth,
    mud: washing.mud,
    get pools() {
      return pools;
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
    get time() {
      return timeOfDay(ticks);
    },
    get weather() {
      return skies.at(-1)!.weather;
    },
    get weatherHeld() {
      return weatherCycle.setting !== "auto";
    },
    switchTo(weather) {
      weatherCycle.hold(weather);
      changeSky(weather);
    },
    releaseWeather() {
      weatherCycle.release();
    },
    get still() {
      return still;
    },
    openBy,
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
    tick,
    reset,
    capacity,
    graze(x, y, amount) {
      if (!onMeadow(x, y)) return;
      const cell = cellAt(x, y);
      const eaten = Math.min(amount, grass[cell]! - GRASS_FLOOR);
      if (eaten <= 0) return;
      grass[cell] = grass[cell]! - eaten;
      grassHealth[cell] = Math.max(0, grassHealth[cell]! - eaten / Math.max(eaten, allows(cell)));
    },
    stay(x, y, seconds) {
      const same = patch !== undefined && patch.x === x && patch.y === y;
      patch = { x, y, radius: patchRadius(seconds), before: same ? patch!.before : 0 };
      countGreened(x, y, greenPatch(0));
    },
    leave() {
      patch = undefined;
    },
    wake(x, y, radius) {
      green(x, y, radius, Math.max(0, radius - WOKEN_EDGE));
      disc(x, y, radius, (cell) => (stoodOver[cell] ||= 2));
    },
    riseTo(level) {
      if (river === undefined || level <= riverLevel) return;
      const trickled = riverLevel < TRICKLE;
      riverLevel = Math.min(1, level);
      if (trickled && riverLevel >= TRICKLE) rewater();
    },
    green(x, y) {
      green(x, y, GREEN_RADIUS, GREEN_FULL);
      countGreened(x, y, GREENING_CELLS);
    },
    get greened() {
      return Math.floor(greened / GREENING_CELLS);
    },
    greenedNear: (within) => Math.floor(places.reduce((sum, at) => sum + (Math.max(Math.abs(at.x - place.x), Math.abs(at.y - place.y)) <= within ? at.greened : 0), 0) / GREENING_CELLS),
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
      return nearestShore(pools, x, y);
    },
    plant: (x, y, kind) => plant(x, y, kind),
    lushFor,
    crowdIn: (x, y, kind) => add(x, y, 0, kind),
    floatIn: (x, y) => lilies.crowdIn(x, y, ticks),
    stage,
    harm: (flower) => flowerHarm[flower] as Harm,
    pollinate(flower) {
      if (flower >= 0 && flower < flowerCount) flowerPollen[flower] = flowerPollen[flower]! + 1;
    },
    rain(x, y) {
      disc(x, y, RAIN_RADIUS, (cell, share) => {
        water[cell] = Math.min(1, water[cell]! + RAIN_WATER * share);
        without[cell] = dry[cell] = fleeting[cell] = 0;
        flow.depth[cell] = flow.depth[cell]! + RAIN_POUR * share;
      });
    },
    flowersNear(x, y, radius, found) {
      flowers.query(x, y, radius, found);
    },
  };

  function onMeadow(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < size && y < size;
  }

  // Whether something may grow at (x, y): on the land, off its rim.
  function onLand(x: number, y: number): boolean {
    return Math.abs(x - size / 2) <= size / 2 - RIM && Math.abs(y - size / 2) <= size / 2 - RIM && onMeadow(x, y);
  }
}

// How much of the cell whose low corner is at (u, v) from the meadow's middle is dirt patch: the most of it found across
// the cell, so a patch's ground is brown to its edge. The patches never depend on the seed, so each is worked out once.
const dirtSeen = new Map<number, number>();
function dirtCell(u: number, v: number): number {
  const key = (2 * u + 8192) * 16384 + 2 * v + 8192;
  let most = dirtSeen.get(key);
  if (most !== undefined) return most;
  most = 0;
  for (let j = 0.125; j < 1; j += 0.25) for (let i = 0.125; i < 1; i += 0.25) most = Math.max(most, dirtAt(u + i, v + j));
  dirtSeen.set(key, (most = Math.fround(most)));
  return most;
}

// Each of these cells' distance to the nearest of them holding 0, over cells a step or a diagonal apart, in place: two
// passes, down and back up (Borgefors's chamfer distance).
function chamfer(distance: Float32Array, size: number, { minX, minY, maxX, maxY }: Area): void {
  const diagonal = Math.SQRT2;
  for (let y = minY; y < maxY; y += 1) {
    for (let x = minX; x < maxX; x += 1) {
      const cell = y * size + x;
      let d = distance[cell]!;
      if (x > minX) d = Math.min(d, distance[cell - 1]! + 1);
      if (y > minY) d = Math.min(d, distance[cell - size]! + 1);
      if (x > minX && y > minY) d = Math.min(d, distance[cell - size - 1]! + diagonal);
      if (x < maxX - 1 && y > minY) d = Math.min(d, distance[cell - size + 1]! + diagonal);
      distance[cell] = d;
    }
  }
  for (let y = maxY - 1; y >= minY; y -= 1) {
    for (let x = maxX - 1; x >= minX; x -= 1) {
      const cell = y * size + x;
      let d = distance[cell]!;
      if (x < maxX - 1) d = Math.min(d, distance[cell + 1]! + 1);
      if (y < maxY - 1) d = Math.min(d, distance[cell + size]! + 1);
      if (x < maxX - 1 && y < maxY - 1) d = Math.min(d, distance[cell + size + 1]! + diagonal);
      if (x > minX && y < maxY - 1) d = Math.min(d, distance[cell + size - 1]! + diagonal);
      distance[cell] = d;
    }
  }
}

function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// The level a cell's water soaks back to, given the one it rests at and how long it has gone without water.
function restsAt(rest: number, without: number): number {
  if (without <= DRY_AFTER) return rest;
  const fall = (from: number): number => Math.min(1, Math.max(0, (without - from) / DRIES_OVER));
  const warned = Math.min(rest, WARNING_WATER);
  return (rest + (warned - rest) * fall(DRY_AFTER)) * (1 - fall(CRACKS_FROM));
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
