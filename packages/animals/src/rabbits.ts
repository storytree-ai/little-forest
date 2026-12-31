import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAWN_SECONDS, DAY_SECONDS, DUSK_SECONDS } from "@little-forest/meadow/day";
import { lushness } from "@little-forest/meadow/health";
import { BURROW_RADIUS, GRASS_FLOOR, GRASS_MOST, LONG_GRASS, MEADOW_SIZE, PLANT_SPREAD, SHRUB, TREE, type Footprint, type Meadow, type Place, type PlantKind } from "@little-forest/meadow/meadow";
import { OPEN_BELOW } from "@little-forest/meadow/water";

import { forestEdge } from "./edges.ts";
import { createFondness, type Her, stepAt, walks } from "./fondness.ts";
import { CLEARANCE, createWays } from "./ways.ts";

// The rabbits: the meadow's grazing loop. Never placed by her and never there at the start, they come out of the wider
// forest as she greens it (Mick, 2026-12-17: "you attract the rabbits from the wider area by making your area of the
// forest look nice"), walking in from a random spot along the edge of what she sees (edges.ts, ADR-0036 D1). They come
// slowly (ADR-0038 D4; Mick, voice.note_cddf0e712b5a: "one bunny ... just to get the game going. But your second bunny
// should be relatively hard"): one soon after she first greens, the next only once she has greened much more of the
// glade, with rain pooled in the land's hollows, and each further one harder again; never a horde. They hop to the best grass near them and munch it down, and the grass they
// eat stands shorter, with no dirt left (its hidden health, meadow.ts; ADR-0051 D7), growing again only slowly, after rain, by water or
// where she works: her work and their grazing balance. Grazed past what is left of it (Noy-Meir 1975's tipping
// point), the glade goes bare, and a rabbit shows its hunger, thin and slow, sniffing at bare ground, then wanders off
// by the nearest edge; one by one they go until the green comes back. Every so often a rabbit gets thirsty and hops to
// the nearest water (a rain pool, the only water there is, ADR-0043 D2) to drink at its edge; with none to drink at it shows
// its thirst and wanders off too, and no more come till there is water. A rabbit well fed and watered for a while digs
// a burrow in the glade, which stays its home: it goes back to rest there after a drink. Rabbits are out by day (ADR-0044 D1, ADR-0048 D1): through the long dusk each goes home, unhurried, in its own time, and down into
// its burrow, out of sight (Mick, voice.note_b67976f611d0: "they don't really disappear into the burrow ... It seems like
// they just sit on it"), sleeps through the short night, and comes back up out of it at dawn or a little after; one with
// no burrow yet sleeps where it is. While it sleeps it grows no hungrier or thirstier, so the night never costs her a
// rabbit (ADR-0044 D5). When flood water rises toward
// a rabbit, whatever it is doing, it hops away from it to dry and higher ground near by, or, with none left in reach,
// out of the forest by the nearest edge, gently and unharmed (ADR-0039; Mick, voice.note_84d6f4bddff4: "a flooding
// mechanic that floods the map and then the rabbits will run away"). Nothing shows how fed,
// or watered a rabbit is but what it does (no bar, no number). They eat grass, never her flowers. An unhappy one leaves; only a fox ever takes one (foxes.ts).
// Two or more that have eaten, drunk, made their home and rested in it have babies, while the land round them can feed more
// (ADR-0040 D8; Mick, voice.note_d23b835e52c7): one comes up out of its burrow from a rest or a sleep, and small ones after it,
// that grow. No mating is shown.
// The moment she switches rain on, every rabbit near her stops what it is doing and bolts for its burrow, down out of the
// wet, or, with none, for the nearest bush or tree, to sit tight there; in the sun they come out again, each in its own
// time (ADR-0044 D1). While it rains none grows hungry or thirsty, and sheltering is not the rest babies follow,
// so rain never costs her a rabbit nor breeds her one (D5). A flood still moves one first.
// Her they bolt from at first; and slowly, by the time she idles near them, they come to watch her from a distance, to graze
// round her and take no notice, to hop closer one at a time, and much later to curl up beside her (ADR-0052 D3; TRUST_STEPS).
// Wherever they hop they go round the solid things in the way (ways.ts), never through one.
//
// The glade is wherever she is (ADR-0040 D5): the place she is in (meadow.ts), whose green brings a rabbit there, and which
// that rabbit then lives in, grazing and digging its burrow there wherever she goes. One that is far from her, off the
// living cells, keeps still with the forest there till she comes back. How hard the next is to earn goes by the rabbits
// near her, so stepping to one side never brings a horde, and far off on new land a first comes as easily as it did.
// Structure of arrays, packed
// (the last rabbit takes a leaver's place), ticked with the meadow at its fixed rate, seeded.

// What they come and go by is the glade's green (gladeGreen): its grass over the floor where they graze, in lush cells'
// worth, 0 to the 81 cells they graze. Once she has greened, a rabbit comes when the glade's green has held at
// RABBIT_GRASS[n] (n the rabbits staying already) for ARRIVE_AFTER seconds, the first, SECOND_AFTER, the second, or
// n times LATER_AFTER, every later one, and all but the first only once there is water: the first
// soon, the second only once about half of the glade is green and watered and stays so for most of a minute (ADR-0040
// D4 made it a little easier; Mick, voice.note_684a878d835e), each further one harder again. No more come than
// RABBIT_GRASS has lines, so a few at the most; past that they are born here, up to RABBITS_MOST near her. One tap of rain greens
// nearly all the glade by itself (its green grows from her few greenings to some 70 in three minutes), so the glade's
// green alone cannot tell her effort: each rabbit also wants her to have greened RABBIT_GREENINGS[n] greenings' worth
// of ground (GREENING_CELLS each, counted once a cell, never by her stops: ADR-0046 D4) since the
// forest started, the first once, the second more times than a first few greenings
// (increment_abea1f9c6697: three greenings, a hole and a tap of rain had brought a second at 83 s), each further one
// more again.
export const RABBIT_GRASS = [8, 42, 62, 70] as const;
export const RABBIT_GREENINGS = [1, 6, 16, 24] as const;
export const ARRIVE_AFTER = 4;
export const SECOND_AFTER = 40;
export const LATER_AFTER = 60;
export const RABBITS_MOST = 12;
// And all over a bigger forest. Places whose middles are this near, in cells either way, count as one for how many rabbits
// live there and how often she has greened.
export const FOREST_RABBITS_MOST = 40;
export const NEAR_PLACES = 20;
// Rabbits go hungry when the glade's green falls below HUNGRY_GRASS for each staying, held for HUNGRY_AFTER seconds:
// then one rabbit shows its hunger for HUNGRY_SECONDS and leaves, and the count starts again. A rabbit is well fed at
// FED_GRASS for each, well over the hungry line, so rabbits never flicker in and out: a hungry rabbit whose green comes
// back to it grazes again.
export const HUNGRY_GRASS = 4;
export const FED_GRASS = 10;
export const HUNGRY_AFTER = 5;
export const HUNGRY_SECONDS = 6;
// What it wants is seen in what it does (ADR-0052 D7). A hungry rabbit searches the ground, sniffing at a patch for SNIFFS_AT
// seconds and going on to the next, the barest near it first; a thirsty one with no water to get to looks about for it from
// one low place, where rain would lie, for LOOKS_FROM seconds, and then from another. Of places as good, it goes by CHANCE.
export const SNIFFS_AT = 0.8;
export const LOOKS_FROM = 4;
// The next place is no further off than this, in cells.
const SEARCH_REACH = 1;
const CHANCE = 0.1;
// How far a rabbit looks for grass, in cells, and how much less a cell's grass seems for each cell further off.
export const GRAZE_REACH = 3;
// It grazes no closer than this to the glade's near sides (its high x and y, nearest her), whose bushes would hide it.
export const NEAR_SIDE = 1;
const FURTHER_COSTS = 0.05;
// A rabbit munches a cell for up to MUNCH_SECONDS, eating EAT_RATE of its grass a second, and moves on sooner once it
// has eaten it down to EATEN_DOWN: slowly, a lush cell's grass in under twenty seconds (no faster, for it is
// out eating all day), so one rabbit eats a few cells
// of her green short a minute.
export const MUNCH_SECONDS = 18;
export const EAT_RATE = 0.05;
const EATEN_DOWN = 0.12;
// A rabbit gets thirsty THIRSTY_AFTER seconds after it last drank (or came in), and hops to the nearest water to drink at its
// edge for DRINK_SECONDS. Should the water draw back
// meanwhile, its drinking spot more than SHORE_MOVED cells off, it follows. With no water it can get to, it shows its thirst for THIRSTY_SECONDS, then
// wanders off: a slow warning (ADR-0008), for rain's pools are the only water there is (ADR-0043 D2), and the first rabbit
// is often here before she first dances for any.
export const THIRSTY_AFTER = 60;
export const DRINK_SECONDS = 3;
export const THIRSTY_SECONDS = 120;
const SHORE_MOVED = 0.25;
// A rabbit happy with its grass (the glade's green at HAPPY_GRASS for each staying) and watered (it has drunk, and is not yet thirsty)
// for HAPPY_AFTER seconds makes a home: a burrow with room (each holds BURROW_HOLDS rabbits), or else it digs one, for
// DIG_SECONDS, up to BURROWS_MOST in the glade. After each drink it goes home and rests there for REST_SECONDS.
export const HAPPY_GRASS = 6;
export const HAPPY_AFTER = 45;
export const BURROW_HOLDS = 3;
export const BURROWS_MOST = 4;
// How far from where it is a rabbit looks for the higher ground to dig its burrow on, in cells: across the glade it
// grazes, so it finds the glade's rise wherever it is.
export const BURROW_REACH = 8;
export const DIG_SECONDS = 4;
export const REST_SECONDS = 5;
// Between BED_FROM and BED_LAST of the way through the dusk, each at its own time, a rabbit sets off home to sleep between
// mouthfuls, at HOME_SPEED; the last still has time to walk there before it is dark. It wakes from WAKE_FROM to WAKE_LAST
// seconds after the night ends, so some are up at dawn and some only once it is day. At home, resting or asleep, it goes
// down into its burrow over DOWN_SECONDS, out of sight, and comes back up out of it as long at the end.
export const BED_FROM = 0.4;
export const BED_LAST = 0.75;
export const HOME_SPEED = 0.8;
export const WAKE_FROM = 10;
export const WAKE_LAST = 45;
export const DOWN_SECONDS = 0.8;
// Babies: a grown rabbit that has drunk comes up from a rest or a sleep in its burrow, another such lives in the same
// glade, and up to
// LITTER babies are born there, if none were in that glade for BREED_AFTER seconds: each only if the glade's green would
// still be BREED_GRASS for every rabbit with it (more than
// keeps them happy, for all of them graze all day), water to drink stands within BREED_WATER cells of the burrow, and fewer
// than RABBITS_MOST live near her. So they breed as far as the land carries, and stop when grass or water runs short,
// well before any goes hungry. A baby is grown GROW_SECONDS later; one whose burrow is overfull then makes its own home.
export const LITTER = 2;
export const BREED_AFTER = 90;
export const BREED_GRASS = 7;
export const BREED_WATER = 12;
export const GROW_SECONDS = 120;
// The flood: every FLOOD_LOOK seconds a rabbit looks at the standing water within FLOOD_NEAR cells of it, and
// if any is rising, deeper than OPEN_BELOW and up by RISING cells of depth a second or more, it runs from it: to the highest dry ground within FLEE_FAR cells it can get to (a little lower for being further off, by
// FLEE_COSTS a cell), dry being no water within FLEE_CLEAR cells; with none, out by the nearest edge, wading if it must.
// A pool settled still, drying slowly, falls, so a rabbit grazes and drinks beside it unafraid.
export const FLOOD_LOOK = 0.5;
export const FLOOD_NEAR = 1.5;
export const RISING = 0.001;
export const FLEE_FAR = 7;
export const FLEE_CLEAR = 2;
const FLEE_COSTS = 0.02;
// Hopping speeds, in cells a second: brisk while grazing, slow and short when hungry or thirsty, a tired pace on the way
// out. Each hop takes HOP_SECONDS.
export const HOP_SPEED = 1.2;
export const HUNGRY_SPEED = 0.35;
export const LEAVE_SPEED = 0.9;
export const HOP_SECONDS = 0.4;
// The rain (ADR-0044 D1): the moment it starts a rabbit bolts at BOLT_SPEED for its burrow, or, with none it can get to,
// for the nearest bush or tree, where rabbits sit SIT_APART from each other. It comes out again once the sun has held for
// OUT_AFTER seconds and up to OUT_SPREAD more, each rabbit its own time, or, by night, sleeps on till morning. Rain left on for
// DIGS_IN_AFTER seconds, longer than any passing shower, one still out in it with no burrow goes down one with room, or
// digs one, one at a time so that the others go in with it: her company holds a rabbit's needs, so
// one much by her may have made no home before the rain.
export const BOLT_SPEED = 3;
export const SIT_APART = 0.6;
export const OUT_AFTER = 1;
export const OUT_SPREAD = 4;
export const DIGS_IN_AFTER = 100;

// A fox (foxes.ts): as it comes near, every rabbit out within its reach stops and stares at it, the warning; as it runs
// at them, each bolts for cover no further off than COVER_REACH: its burrow, or a bush, a tree or a clump of long grass that
// is not on the fox's side. In cover it is safe; now and then one freezes instead, still staring, and is caught. With none so near it runs from the fox in the open, RUN_FAR cells at a
// time, and can be caught. The fox gone, they come out again, each in its own time, no hungrier or thirstier for it.
export const COVER_REACH = 2.6;
const RUN_FAR = 5;
const LONG_ENOUGH = 0.5;
// Those within GATHERS_WITHIN cells of her as a fox comes near her gather round her instead (contract 4.12, ADR-0052 D6), however little they
// trust her yet: on the first of GATHERS_ROUND with room, in cells from her, at GATHER_SPEED; one with the fox nearer it than this stays out of it.
export const GATHERS_WITHIN = 7;
const GATHERS_ROUND = [1.1, 1.8, 2.5] as const;
const GATHER_SPEED = 2;
const TOO_NEAR_FOX = 2.5;

// Her (ADR-0047 D4 to D7, ADR-0052 D1 to D3). Rabbits run from her at first and slowly learn to trust her. Their trust is one
// number for the whole forest, held by no one rabbit, so none is hers: the seconds she has idled with a rabbit out within
// TRUST_WITHIN cells of her (fondness.ts). It only ever grows, and starts at nothing in a new forest. TRUST_STEPS is how they are
// with her at each step of it, and all there is to tune. Left alone she earns some 35 seconds of it a minute, for nights, rain
// and rabbits elsewhere earn none:
//   from      the trust it begins at, in seconds
//   scared    how near she may walk before one runs, in cells (0: they run no more)
//   runs      how far it runs from her
//   heeds     how near she may walk before one freezes where it is and watches her, in cells, and as she stands one at a time
//             looks up at her (0: they take no notice)
//   watches   how long one stands still and watches her, in seconds
//   keeps     how far from her they would rather graze, in cells
//   near      how near her one comes, in cells
//   stops     how long it stops for between creeps, in seconds (0: it hops straight over)
//   company   how many come to her at once (0: none comes)
//   stays     how long one stays by her before it grazes again, in seconds, so they take turns
//   grazers   how many graze the grass round her feet
export const BOLTING = 0;
export const WATCHFUL = 1;
export const NEARBY = 2;
export const CURIOUS = 3;
export const TRUSTING = 4;
export const BONDED = 5;
// What a rabbit's body tells of its trust (ADR-0047 D4), told by nothing else: no sign or mark is over any rabbit.
// Curious, it stands up on its back legs; trusting, it sniffs her, then rubs its chin on her; bonded, it flops on its side by
// her, or leaps for joy, and then curls up beside her. Which of the two goes by turns among all who come, so neither is any one rabbit's own (D5).
export const STANDS_UP = 1;
export const SNIFFS = 2;
export const RUBS = 3;
export const FLOPS = 4;
export const LEAPS = 5;
export const CURLS = 6;
export interface TrustStep {
  readonly from: number;
  readonly scared: number;
  readonly runs: number;
  readonly heeds: number;
  readonly watches: number;
  readonly keeps: number;
  readonly near: number;
  readonly stops: number;
  readonly company: number;
  readonly stays: number;
  readonly grazers: number;
}
export const TRUST_STEPS: readonly TrustStep[] = [
  { from: 0, scared: 5, runs: 5, heeds: 0, watches: 0, keeps: 4.5, near: 0, stops: 0, company: 0, stays: 0, grazers: 0 },
  { from: 120, scared: 2.5, runs: 2.5, heeds: 7, watches: 3.5, keeps: 3.5, near: 0, stops: 0, company: 0, stays: 0, grazers: 0 },
  { from: 300, scared: 1.2, runs: 1.2, heeds: 0, watches: 0, keeps: 1.9, near: 0, stops: 0, company: 0, stays: 0, grazers: 3 },
  { from: 540, scared: 1.2, runs: 1.5, heeds: 0, watches: 1, keeps: 1.9, near: 1.5, stops: 1.1, company: 1, stays: 6, grazers: 3 },
  { from: 800, scared: 1, runs: 1.5, heeds: 0, watches: 1, keeps: 0, near: 0.65, stops: 0.4, company: 2, stays: 12, grazers: 3 },
  { from: 1080, scared: 0, runs: 0, heeds: 0, watches: 0, keeps: 0, near: 0.65, stops: 0, company: 3, stays: 30, grazers: 3 },
];
export const TRUST_WITHIN = 8;
// How far off a rabbit sees her stand still and may come; how long she must have stood, in seconds, first; and how long one
// that has been by her grazes before it comes again.
export const NOTICES = 8;
export const CALM_AFTER = 1;
export const COMES_AGAIN = 12;
// It hops till it is CREEP_FROM cells from her, and creeps from there, CREEPS cells a second for CREEPS_FOR seconds (three whole hops) between stops.
const CREEP_FROM = 4.5;
const CREEPS = 1;
const CREEPS_FOR = 3 * HOP_SECONDS;
// A newborn is bolder than a grown rabbit: it lets her this much nearer, as a share, and comes to her as if this many cells nearer.
const YOUNG_NEARER = 0.4;
const YOUNG_FIRST = 4;
// They graze round her within this many cells, but not under her feet; bonded, one curls up by her after this many seconds.
const ROUND_HER = 3.4;
const HER_FEET = 0.6;
const SETTLES = 5;
// Beside her, in seconds since it came: curious, it stands up for STANDS_FOR; trusting, over and over every GREETS, it sniffs her for
// SNIFFS_FOR, then rubs its chin on her till RUBS_TILL; bonded, one flops after FLOPS_AFTER, or leaps at each of LEAPS_AT, a leap
// LEAP_SECONDS long.
const STANDS_FOR = 2;
const GREETS = 7;
const SNIFFS_FOR = 2.2;
const RUBS_TILL = 4.8;
const FLOPS_AFTER = 0.8;
const LEAPS_AT = [0.4, 2.2] as const;
export const LEAP_SECONDS = 1;

export const ARRIVING = 0;
export const GRAZING = 1;
export const HUNGRY = 2;
export const LEAVING = 3;
export const THIRSTY = 4;
export const DRINKING = 5;
export const DIGGING = 6;
export const RESTING = 7;
export const SLEEPING = 8;
export const FLEEING = 9;
export const SHELTERING = 10;
// Stopped, staring at a fox; and in a fox's mouth, or lying where it was put down, still.
export const WARY = 11;
export const CAUGHT = 12;
// Running a little way from her; stopped, watching her; on its way to her, by creeps and stops; and there by her.
export const STARTLED = 13;
export const WATCHING = 14;
export const COMING = 15;
export const WITH_HER = 16;
// Gone to her for a fox about, or there round her, watching it.
export const GATHERED = 17;
export type RabbitState = typeof GATHERED | typeof STARTLED | typeof WATCHING | typeof COMING | typeof WITH_HER | typeof ARRIVING | typeof GRAZING | typeof HUNGRY | typeof LEAVING | typeof THIRSTY | typeof DRINKING | typeof DIGGING | typeof RESTING | typeof SLEEPING | typeof FLEEING | typeof SHELTERING | typeof WARY | typeof CAUGHT;

export type { Her } from "./fondness.ts";
// How near she comes before the one she plays with runs, and how far it runs, in cells.
const PLAYS_WITHIN = 2.6;
const PLAYS_RUNS = 3;

// How many points round the edge a leaving rabbit looks over for the nearest it can get to.
const EDGE_LOOKS = 400;
// A rabbit sheltering by a bush or tree sits this far clear of it, on one of this many sides.
const BESIDE = 0.1;
const SIDES = 12;
// How a rabbit's going along its way stands.
const ARRIVED = 0;
const MOVING = 1;
const STUCK = 2;
// Where a resting or sleeping rabbit is: on its way, there at its burrow, or asleep in the open.
const ON_ITS_WAY = 0;
const IN_BURROW = 1;
const IN_THE_OPEN = 2;

// The rabbits staying: near her, and by the place they live in.
interface Staying {
  near: number;
  readonly by: Map<Place, number>;
}

export interface RabbitsOptions {
  seed?: number;
  // The most rabbits the pool holds: RABBITS_MOST in the game, more for the performance harness's crowd.
  most?: number;
  // Where she is now, in meadow cells, asked each tick; undefined while an event has her. Given none, they take no notice of her.
  her?: () => Her | undefined;
  // For tests only: the trust they start with.
  trust?: number;
}

export interface Rabbits {
  readonly count: number;
  // Per rabbit, the first count of each: a lasting id, where it is (in meadow cells) and was a tick ago, which way it
  // faces (radians in the meadow's plane, from +x toward +y) and its state.
  readonly id: Int32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly lastX: Float32Array;
  readonly lastY: Float32Array;
  readonly heading: Float32Array;
  readonly state: Uint8Array;
  // The cell a grazing rabbit makes for or munches, or the bare cell a hungry one sniffs at (-1 for none); 1 while it
  // munches; 1 on the tick it chose its grass; how far through a hop it is (0 standing, rising to 1 as it lands).
  readonly target: Int32Array;
  readonly munching: Uint8Array;
  readonly picked: Uint8Array;
  readonly hop: Float32Array;
  // Seconds since it last drank (or came in); 1 while it sips at the water's edge; 1 while it shows its thirst, or goes
  // because of it; 1 while it digs; the burrow that is its home (meadow.burrows), -1 for none yet.
  readonly thirst: Float32Array;
  readonly drinking: Uint8Array;
  readonly thirsty: Uint8Array;
  readonly digging: Uint8Array;
  readonly home: Int32Array;
  // How far down into its burrow it is, 0 up on the ground to 1 out of
  // sight in it, and how far it was a tick ago.
  readonly under: Float32Array;
  readonly lastUnder: Float32Array;
  // Where it makes for, to munch, drink, dig or rest: a digging rabbit's burrow will be there.
  readonly spotX: Float32Array;
  readonly spotY: Float32Array;
  // How far grown it is: 0 newborn, 1 grown, as every rabbit that comes in from the forest is.
  readonly grown: Float32Array;
  // 1 while it runs from a flood, or leaves the forest because of one.
  readonly flooded: Uint8Array;
  // 1 while it sits tight out of the rain under a bush or tree, or, with none, in the open; or sleeps in the open.
  readonly tucked: Uint8Array;
  // What its body shows of its trust, on its way to her or by her (STANDS_UP to CURLS, 0 for nothing), and for how long
  // it has, in seconds.
  readonly showing: Uint8Array;
  readonly shown: Float32Array;
  // The step of trust (TRUST_STEPS) it came to her at, while it is on its way to her or by her.
  readonly cameAt: Uint8Array;
  // Has one on its way to her come round to this side of her instead (an angle from her, as `heading` is), or as near it as it can.
  comeRound(rabbit: number, angle: number): void;
  // 1 while it is safe from a fox in cover; and, caught, how high it is held, in cells.
  readonly covered: Uint8Array;
  readonly aloft: Float32Array;
  // What a fox at (x, y) does to them (foxes.ts), told each tick it goes on: those out within `reach` stop and stare at it;
  // those staring run for cover, but for the one with the id `frozen`, which stares on; it is gone.
  beware(x: number, y: number, reach: number): void;
  bolt(x: number, y: number, frozen?: number): void;
  allClear(): void;
  // A fox about near her, told each tick it is (foxes.ts): those near enough to her gather round her, and watch it till it has gone.
  gather(her: { readonly x: number; readonly y: number }, fox: { readonly x: number; readonly y: number }): void;
  // Whether a rabbit is out where a fox could go for it; and whether it has no cover near.
  outside(rabbit: number): boolean;
  exposed(rabbit: number): boolean;
  // The rabbit with this id, or -1. A fox has caught it; it is held or lies there now; and it is gone.
  indexOf(id: number): number;
  caught(rabbit: number): void;
  carry(rabbit: number, x: number, y: number, heading: number, aloft: number): void;
  take(rabbit: number): void;
  // How many are within `reach` cells of (x, y), but for those leaving or caught.
  within(x: number, y: number, reach: number): number;
  // Tells the rabbits of the ground the foxes' dens take (whether one is within `radius` of (x, y)): none digs there.
  denned(there: (x: number, y: number, radius: number) => boolean): void;
  // How many of them live, and stay, where the forest lives now, round her.
  readonly near: number;
  // The glade's lushness, as last measured.
  readonly lushness: number;
  // How far they have come to trust her, all of them together, in seconds (TRUST_STEPS).
  readonly trust: number;
  // How many near her are hungry, thirsty or on their way out (not run out by a flood), for the forest's health.
  readonly hungry: number;
  // The most rabbits the pool holds.
  readonly most: number;
  tick(): void;
  // Starts over for a fresh meadow: every rabbit gone at once, and the count toward the next drawn afresh from the seed.
  reset(seed: number): void;
  // For the performance harness only, never her play: a rabbit already in the glade at (x, y), grazing. Its index, or
  // -1 if the pool is full.
  crowdIn(x: number, y: number): number;
  // For picture checks only, never her play: they trust her this much, as if she had idled near them so long.
  growFond(trust: number): void;
}

export { lushness };

// A place's green (the glade's, where she is): the grass over the floor where rabbits graze in it (clear of its near
// sides), in lush cells' worth.
export function gladeGreen(meadow: Meadow, { minX, minY, maxX, maxY }: Place = meadow.place): number {
  let sum = 0;
  for (let y = minY; y < maxY - NEAR_SIDE; y += 1) for (let x = minX; x < maxX - NEAR_SIDE; x += 1) sum += Math.max(0, meadow.grass[y * meadow.size + x]! - GRASS_FLOOR);
  return sum / (GRASS_MOST - GRASS_FLOOR);
}

export function createRabbits(meadow: Meadow, { seed = 1, most = meadow.size > MEADOW_SIZE ? FOREST_RABBITS_MOST : RABBITS_MOST, her = () => undefined, trust: startsWith = 0 }: RabbitsOptions = {}): Rabbits {
  const id = new Int32Array(most);
  const x = new Float32Array(most);
  const y = new Float32Array(most);
  const lastX = new Float32Array(most);
  const lastY = new Float32Array(most);
  const heading = new Float32Array(most);
  const state = new Uint8Array(most);
  const target = new Int32Array(most);
  const munching = new Uint8Array(most);
  const picked = new Uint8Array(most);
  const hop = new Float32Array(most);
  const thirst = new Float32Array(most);
  const drinking = new Uint8Array(most);
  const thirsty = new Uint8Array(most);
  const digging = new Uint8Array(most);
  const home = new Int32Array(most);
  const under = new Float32Array(most);
  const lastUnder = new Float32Array(most);
  const grown = new Float32Array(most);
  const flooded = new Uint8Array(most);
  const tucked = new Uint8Array(most);
  const showing = new Uint8Array(most);
  const shown = new Float32Array(most);
  // The step of trust it came to her at, which is what it does there, grow as their trust may meanwhile.
  const cameAt = new Uint8Array(most);
  // Whether, bonded, it leaps this time it is by her, and does not flop; and how many have come so, for they go by turns.
  const leaping = new Uint8Array(most);
  let welcomes = 0;
  const covered = new Uint8Array(most);
  const aloft = new Float32Array(most);
  // Whether it hides from a fox; and whether, with no cover, it runs from it in the open.
  const scared = new Uint8Array(most);
  const running = new Uint8Array(most);
  // Where the fox about is, if one is; and the ground its dens take.
  let danger: { x: number; y: number } | undefined;
  // Where she and a fox near her are, told since the last tick; and as this tick goes by.
  let told: { hx: number; hy: number; fx: number; fy: number } | undefined;
  let refuge: typeof told;
  let dens: (x: number, y: number, radius: number) => boolean = () => false;
  // Where it rests or sleeps (ON_ITS_WAY, IN_BURROW or IN_THE_OPEN).
  const restingAt = new Uint8Array(most);
  // How long it has been happy with its grass and watered, in seconds, and whether it has drunk, and
  // rested in its burrow, since it came.
  const content = new Float32Array(most);
  const drank = new Uint8Array(most);
  const rested = new Uint8Array(most);
  // A munching, sipping, digging or resting rabbit's time at it, or a hungry or thirsty rabbit's time left; where it
  // makes for: in its cell to munch, at the water's edge, its burrow or the edge of the forest.
  const timer = new Float32Array(most);
  const spotX = new Float32Array(most);
  const spotY = new Float32Array(most);
  // The way each is following round things: the place it leads to, the meadow's changes it was worked out for, its
  // points (x and y in turn) and how far along them the rabbit is; and a grass cell it found no way to, passed over.
  const wayToX = new Float64Array(most);
  const wayToY = new Float64Array(most);
  const wayFor = new Int32Array(most).fill(-1);
  const along = new Int32Array(most);
  const avoid = new Int32Array(most).fill(-1);
  // Whether a sheltering or sleeping rabbit is coming up out of its burrow again: once it is, it comes all the way.
  const comingUp = new Uint8Array(most);
  // And whether it makes for its burrow, not a bush or tree.
  const homing = new Uint8Array(most);
  const route: number[][] = Array.from({ length: most }, () => []);
  // The place each lives in; and, one leaving, the edge's move it set off by.
  const living: Place[] = Array.from({ length: most }, () => meadow.place);
  const wentBy = new Int32Array(most);
  // Seconds till it may come to her again.
  const shy = new Float32Array(most);
  // How long one searching has been at the place it came to, in seconds.
  const stopped = new Float32Array(most);
  // Where she is, if they may mind her now; whether she walks; and how long she has stood still, in seconds.
  let she: Her | undefined;
  let walking = false;
  let calm = 0;
  // Whether she has just now stood long enough for them to come.
  let settledDown = false;
  const fondness = createFondness(TRUST_STEPS.at(-1)!.from, startsWith);
  const columns = [showing, shown, cameAt, leaping, shy, stopped, id, x, y, lastX, lastY, heading, state, target, munching, picked, hop, thirst, drinking, thirsty, digging, home, under, lastUnder, grown, flooded, tucked, restingAt, content, drank, rested, timer, spotX, spotY, wayToX, wayToY, wayFor, along, avoid, comingUp, homing, wentBy, covered, aloft, scared, running];
  const edge = forestEdge(meadow.size);
  const ways = createWays(meadow);
  const { size } = meadow;
  let random = mulberry32(seed);
  let count = 0;
  let nextId = 1;
  let lush = 0;
  let near = 0;
  // By place, the ticks it has held green enough for another rabbit, and under the hungry line.
  let fedTicks = new WeakMap<Place, number>();
  let hungryTicks = new WeakMap<Place, number>();
  // And the tick the last babies were born there.
  let bredAt = new WeakMap<Place, number>();
  // Whether a rabbit has gone thirsty here since there was last water: then no more come till there is.
  let parched = false;
  // The water's depth over each cell when it was last looked at, and ticks till the next look.
  const lastDepth = Float32Array.from(meadow.depth);
  let floodLook = 0;
  let waterSeen = -1;
  // Seconds since the last night ended; and how long this rain has lasted, 0 in the sun.
  let sinceNight = 0;
  let rainedFor = 0;
  // The green grows nothing solid by itself round a rabbit, where it sits or along the hop it is on, by CLEARANCE.
  meadow.walkedBy((px, py, radius) => {
    if (dens(px, py, radius)) return true;
    for (let rabbit = 0; rabbit < count; rabbit += 1) {
      const points = route[rabbit]!;
      const next = wayFor[rabbit]! >= 0 && along[rabbit]! + 1 < points.length;
      const [tx, ty] = next ? [points[along[rabbit]!]!, points[along[rabbit]! + 1]!] : [x[rabbit]!, y[rabbit]!];
      if (segmentDistance(px, py, x[rabbit]!, y[rabbit]!, tx, ty) < radius + CLEARANCE) return true;
    }
    return false;
  });

  // Hops rabbit toward (tx, ty) at speed, a hop at a time; whether it is there (and has landed).
  function hopTo(rabbit: number, tx: number, ty: number, speed: number): boolean {
    const dx = tx - x[rabbit]!;
    const dy = ty - y[rabbit]!;
    const distance = Math.hypot(dx, dy);
    if (distance <= 1e-4) {
      hop[rabbit] = 0;
      return true;
    }
    heading[rabbit] = Math.atan2(dy, dx);
    hop[rabbit] = (hop[rabbit]! + TICK_SECONDS / HOP_SECONDS) % 1;
    const step = speed * TICK_SECONDS;
    if (distance <= step) {
      x[rabbit] = tx;
      y[rabbit] = ty;
      hop[rabbit] = 0;
      return true;
    }
    x[rabbit] = x[rabbit]! + (dx / distance) * step;
    y[rabbit] = y[rabbit]! + (dy / distance) * step;
    return false;
  }

  function stillClear(rabbit: number): boolean {
    const points = route[rabbit]!;
    let [ax, ay] = [x[rabbit]!, y[rabbit]!];
    for (let k = along[rabbit]!; k + 1 < points.length; k += 2) {
      if (!ways.clear(ax, ay, points[k]!, points[k + 1]!)) return false;
      [ax, ay] = [points[k]!, points[k + 1]!];
    }
    return true;
  }

  // Hops rabbit along its way round things to (tx, ty) at speed: ARRIVED once there, STUCK with no way there.
  function go(rabbit: number, tx: number, ty: number, speed: number): typeof ARRIVED | typeof MOVING | typeof STUCK {
    // Where things stand has changed: its way holds while what is left of it is still clear.
    if (wayFor[rabbit]! >= 0 && wayFor[rabbit] !== meadow.changes && wayToX[rabbit] === tx && wayToY[rabbit] === ty && stillClear(rabbit)) wayFor[rabbit] = meadow.changes;
    if (wayFor[rabbit] !== meadow.changes || wayToX[rabbit] !== tx || wayToY[rabbit] !== ty) {
      const found = ways.way(x[rabbit]!, y[rabbit]!, tx, ty);
      if (found === undefined) {
        wayFor[rabbit] = -1;
        hop[rabbit] = 0;
        return STUCK;
      }
      route[rabbit] = found;
      along[rabbit] = 0;
      [wayToX[rabbit], wayToY[rabbit], wayFor[rabbit]] = [tx, ty, meadow.changes];
    }
    const points = route[rabbit]!;
    if (along[rabbit]! + 1 >= points.length) return ARRIVED;
    const hopping = hop[rabbit]!;
    if (!hopTo(rabbit, points[along[rabbit]!]!, points[along[rabbit]! + 1]!, speed)) return MOVING;
    along[rabbit] = along[rabbit]! + 2;
    if (along[rabbit]! + 1 >= points.length) return ARRIVED;
    // At a bend in its way, its hop carries on.
    hop[rabbit] = (hopping + TICK_SECONDS / HOP_SECONDS) % 1;
    return MOVING;
  }

  // The best grass in reach of the rabbit that no other rabbit is at or making for, a little less for being further
  // off; -1 if there is none.
  function bestGrass(rabbit: number, worth: (cell: number) => number, reach = GRAZE_REACH): number {
    const { keeps } = step();
    const cx = Math.floor(x[rabbit]!);
    const cy = Math.floor(y[rabbit]!);
    const { minX, minY, maxX, maxY } = living[rabbit]!;
    // Only grass it can get to, round whatever is in the way.
    const reached = ways.regionOf(x[rabbit]!, y[rabbit]!);
    let best = -1;
    let bestScore = -Infinity;
    for (let j = Math.max(minY, cy - reach); j <= Math.min(maxY - 1 - NEAR_SIDE, cy + reach); j += 1) {
      for (let i = Math.max(minX, cx - reach); i <= Math.min(maxX - 1 - NEAR_SIDE, cx + reach); i += 1) {
        const cell = j * size + i;
        if (cell === avoid[rabbit] || taken(rabbit, cell) || !ways.open(i + 0.5, j + 0.5) || ways.regionOf(i + 0.5, j + 0.5) !== reached) continue;
        // Till they trust her a little, the grass round her is the last they choose, and the nearer her the later.
        const within = she === undefined || keeps === 0 ? 0 : keeps - Math.hypot(i + 0.5 - she.x, j + 0.5 - she.y);
        const byHer = within > 0 ? 1 + within : 0;
        const score = worth(cell) - FURTHER_COSTS * Math.hypot(i + 0.5 - x[rabbit]!, j + 0.5 - y[rabbit]!) - byHer + random() * 0.01;
        if (score > bestScore) {
          bestScore = score;
          best = cell;
        }
      }
    }
    // Out of reach of the glade's grass (back from a drink at water beyond it): the best anywhere in the glade.
    if (best < 0 && reach < MEADOW_SIZE) return bestGrass(rabbit, worth, MEADOW_SIZE);
    return best;
  }

  function taken(rabbit: number, cell: number): boolean {
    for (let other = 0; other < count; other += 1) if (other !== rabbit && target[other] === cell) return true;
    return false;
  }

  function aimAt(rabbit: number, cell: number): void {
    target[rabbit] = cell;
    // Somewhere in the middle of the cell, never quite the same spot twice.
    spotX[rabbit] = (cell % size) + 0.3 + random() * 0.4;
    spotY[rabbit] = Math.floor(cell / size) + 0.3 + random() * 0.4;
    // Never in among a solid thing: then the cell's middle, which is clear.
    if (cell >= 0 && !ways.open(spotX[rabbit]!, spotY[rabbit]!)) [spotX[rabbit], spotY[rabbit]] = [(cell % size) + 0.5, Math.floor(cell / size) + 0.5];
  }

  // A rabbit comes out of the wider forest: from a random spot along the edge it can get from to somewhere in the
  // glade, making for that.
  function arrive(): void {
    const { place } = meadow;
    const { minX, minY, maxX } = place;
    const across = maxX - minX - NEAR_SIDE;
    for (let tries = 0; tries < 30; tries += 1) {
      const [gx, gy] = [minX + random() * across, minY + random() * across];
      if (!ways.open(gx, gy)) continue;
      const from = ways.nearestOpen(...pointOf(edge.along(random())));
      if (from === undefined || ways.regionOf(from.x, from.y) !== ways.regionOf(gx, gy)) continue;
      const rabbit = enter(from.x, from.y, ARRIVING);
      [spotX[rabbit], spotY[rabbit]] = [gx, gy];
      thirst[rabbit] = random() * 10;
      place.kept = true;
      return;
    }
  }

  function enter(at: number, on: number, as: RabbitState): number {
    const rabbit = count;
    count += 1;
    id[rabbit] = nextId;
    living[rabbit] = meadow.place;
    nextId += 1;
    x[rabbit] = lastX[rabbit] = at;
    y[rabbit] = lastY[rabbit] = on;
    heading[rabbit] = 0;
    state[rabbit] = as;
    target[rabbit] = -1;
    munching[rabbit] = 0;
    picked[rabbit] = 0;
    hop[rabbit] = 0;
    timer[rabbit] = 0;
    thirst[rabbit] = 0;
    drinking[rabbit] = 0;
    thirsty[rabbit] = 0;
    digging[rabbit] = 0;
    home[rabbit] = -1;
    under[rabbit] = lastUnder[rabbit] = 0;
    grown[rabbit] = 1;
    flooded[rabbit] = 0;
    tucked[rabbit] = comingUp[rabbit] = 0;
    covered[rabbit] = aloft[rabbit] = scared[rabbit] = running[rabbit] = 0;
    restingAt[rabbit] = ON_ITS_WAY;
    content[rabbit] = 0;
    drank[rabbit] = 0;
    rested[rabbit] = 0;
    wayFor[rabbit] = -1;
    avoid[rabbit] = -1;
    shy[rabbit] = 0;
    return rabbit;
  }

  // Off it goes, out of the forest by the nearest edge it can get to.
  function leave(rabbit: number): void {
    state[rabbit] = LEAVING;
    target[rabbit] = -1;
    munching[rabbit] = drinking[rabbit] = digging[rabbit] = 0;
    tucked[rabbit] = comingUp[rabbit] = 0;
    under[rabbit] = 0;
    wentBy[rabbit] = edge.moves;
    const region = ways.regionOf(x[rabbit]!, y[rabbit]!);
    const near = edge.nearest(x[rabbit]!, y[rabbit]!);
    let best = Infinity;
    [spotX[rabbit], spotY[rabbit]] = [near.x, near.y];
    if (ways.open(near.x, near.y) && ways.regionOf(near.x, near.y) === region) return;
    for (let look = 0; look < EDGE_LOOKS; look += 1) {
      const out = ways.nearestOpen(...pointOf(edge.along(look / EDGE_LOOKS)));
      if (out === undefined || ways.regionOf(out.x, out.y) !== region) continue;
      const away = Math.hypot(out.x - x[rabbit]!, out.y - y[rabbit]!);
      if (away < best) [best, spotX[rabbit], spotY[rabbit]] = [away, out.x, out.y];
    }
  }

  // Where a thirsty rabbit drinks: just out of the water from its nearest edge, toward the rabbit; undefined with no
  // water it can get to.
  function drinkingSpot(rabbit: number): { x: number; y: number } | undefined {
    const shore = meadow.nearestWater(x[rabbit]!, y[rabbit]!);
    if (shore === undefined) return undefined;
    const away = Math.max(1e-6, shore.distance);
    const out = CLEARANCE + 0.08;
    const spot = ways.nearestOpen(shore.x + ((x[rabbit]! - shore.x) / away) * out, shore.y + ((y[rabbit]! - shore.y) / away) * out);
    if (spot === undefined || ways.regionOf(spot.x, spot.y) !== ways.regionOf(x[rabbit]!, y[rabbit]!)) return undefined;
    return spot;
  }

  function getThirsty(rabbit: number): void {
    munching[rabbit] = 0;
    target[rabbit] = -1;
    const spot = drinkingSpot(rabbit);
    if (spot !== undefined) {
      state[rabbit] = DRINKING;
      timer[rabbit] = 0;
      [spotX[rabbit], spotY[rabbit]] = [spot.x, spot.y];
      return;
    }
    state[rabbit] = THIRSTY;
    thirsty[rabbit] = 1;
    timer[rabbit] = THIRSTY_SECONDS;
    parched = true;
    // First of all from where it is.
    hop[rabbit] = stopped[rabbit] = 0;
  }

  // How good a cell is to search next: for grass, the barer the better; for water, the lower.
  const bare = (cell: number): number => CHANCE * random() - meadow.grass[cell]!;
  const low = (cell: number): number => CHANCE * random() - meadow.heightAt((cell % size) + 0.5, Math.floor(cell / size) + 0.5);

  function lookFor(rabbit: number, worth: (cell: number) => number): void {
    aimAt(rabbit, bestGrass(rabbit, worth, SEARCH_REACH));
    stopped[rabbit] = 0;
  }

  // One that wants something goes slowly from place to place looking for it, stopping `rests` seconds at each.
  function search(rabbit: number, worth: (cell: number) => number, rests: number): void {
    if (target[rabbit]! >= 0 && go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HUNGRY_SPEED) === MOVING) return;
    stopped[rabbit] = stopped[rabbit]! + TICK_SECONDS;
    if (stopped[rabbit]! < rests) return;
    // Not the same place again.
    avoid[rabbit] = target[rabbit]!;
    lookFor(rabbit, worth);
  }

  function homedIn(burrow: number): number {
    let homed = 0;
    for (let rabbit = 0; rabbit < count; rabbit += 1) if (home[rabbit] === burrow) homed += 1;
    return homed;
  }

  // The nearest burrow with room that the rabbit can get to; -1 for none.
  function roomyBurrow(rabbit: number): number {
    let nearest = -1;
    let nearestAway = Infinity;
    meadow.burrows.forEach((burrow, k) => {
      if (!lives(burrow.x, burrow.y)) return;
      const away = Math.hypot(burrow.x - x[rabbit]!, burrow.y - y[rabbit]!);
      if (homedIn(k) < BURROW_HOLDS && away < nearestAway && ways.regionOf(burrow.x, burrow.y) === ways.regionOf(x[rabbit]!, y[rabbit]!)) [nearest, nearestAway] = [k, away];
    });
    return nearest;
  }

  // A happy rabbit makes its home: the nearest burrow with room, or a new one dug nearby; whether it found one.
  function makeHome(rabbit: number): boolean {
    const nearest = roomyBurrow(rabbit);
    if (nearest >= 0) {
      home[rabbit] = nearest;
      goHome(rabbit);
      return true;
    }
    const { minX, minY, maxX, maxY } = living[rabbit]!;
    let dug = 0;
    for (const { x: bx, y: by } of meadow.burrows) if (bx >= minX && by >= minY && bx <= maxX && by <= maxY) dug += 1;
    for (let other = 0; other < count; other += 1) if (state[other] === DIGGING && living[other] === living[rabbit]) dug += 1;
    if (dug >= BURROWS_MOST) return false;
    // The highest free ground near it in the glade (ADR-0039 D5: "they naturally pick higher topology places to put
    // their burrow"), clear of its near sides, that it can get to.
    const [lastX, lastY] = [maxX - NEAR_SIDE - 0.6, maxY - NEAR_SIDE - 0.6];
    const [cx, cy] = [Math.min(lastX, Math.max(minX + 0.6, x[rabbit]!)), Math.min(lastY, Math.max(minY + 0.6, y[rabbit]!))];
    const region = ways.regionOf(x[rabbit]!, y[rabbit]!);
    const spot = meadow.higherGround(cx, cy, BURROW_RADIUS + 0.1, BURROW_REACH, (px, py) =>
      px >= minX + 0.5 && py >= minY + 0.5 && px <= lastX && py <= lastY && !dens(px, py, BURROW_RADIUS) && ways.open(px, py) && ways.regionOf(px, py) === region,
    );
    if (spot === undefined) return false;
    state[rabbit] = DIGGING;
    target[rabbit] = -1;
    munching[rabbit] = 0;
    timer[rabbit] = 0;
    [spotX[rabbit], spotY[rabbit]] = [spot.x, spot.y];
    return true;
  }

  // It goes home to rest, or (as) to sleep: down into its burrow. One with no home yet moves into a burrow with
  // room, or else sleeps where it is.
  function goHome(rabbit: number, as: typeof RESTING | typeof SLEEPING = RESTING): void {
    if (home[rabbit]! < 0) home[rabbit] = roomyBurrow(rabbit);
    state[rabbit] = as;
    target[rabbit] = -1;
    munching[rabbit] = thirsty[rabbit] = 0;
    timer[rabbit] = 0;
    restingAt[rabbit] = ON_ITS_WAY;
    if (home[rabbit]! < 0) sleepInTheOpen(rabbit);
    const burrow = meadow.burrows[home[rabbit]!];
    [spotX[rabbit], spotY[rabbit]] = burrow === undefined ? [x[rabbit]!, y[rabbit]!] : [burrow.x, burrow.y];
  }

  function sleepInTheOpen(rabbit: number): void {
    restingAt[rabbit] = IN_THE_OPEN;
    tucked[rabbit] = 1;
    hop[rabbit] = 0;
  }

  // Whether it could be a parent: grown, and with all of a rabbit's needs met.
  function parental(rabbit: number): boolean {
    const as = state[rabbit];
    return grown[rabbit] === 1 && home[rabbit]! >= 0 && drank[rabbit] === 1 && rested[rabbit] === 1 && as !== HUNGRY && as !== THIRSTY && as !== LEAVING && as !== FLEEING && as !== CAUGHT;
  }

  // The rabbit comes up out of its burrow: its babies are born there, if it has a mate in its glade and the land there can
  // carry them. They come up after it one behind another.
  function breed(rabbit: number, green: number, staying: Staying): void {
    const at = living[rabbit]!;
    const burrow = meadow.burrows[home[rabbit]!];
    if (burrow === undefined || !parental(rabbit) || meadow.ticks - (bredAt.get(at) ?? -Infinity) < BREED_AFTER * TICK_HZ) return;
    let mated = false;
    for (let other = 0; other < count; other += 1) if (other !== rabbit && living[other] === at && parental(other)) mated = true;
    if (!mated || (meadow.nearestWater(burrow.x, burrow.y)?.distance ?? Infinity) > BREED_WATER) return;
    for (let baby = 1; baby <= LITTER; baby += 1) {
      const here = (staying.by.get(at) ?? 0) + 1;
      if (count >= most || staying.near >= RABBITS_MOST || green < BREED_GRASS * here) return;
      const born = enter(burrow.x, burrow.y, RESTING);
      living[born] = at;
      home[born] = home[rabbit]!;
      grown[born] = 0;
      under[born] = lastUnder[born] = 1;
      restingAt[born] = IN_BURROW;
      timer[born] = REST_SECONDS - (1 + baby) * DOWN_SECONDS;
      staying.by.set(at, here);
      staying.near += 1;
      bredAt.set(at, meadow.ticks);
    }
  }

  // It has rested or slept, in its burrow or out of it.
  function rise(rabbit: number, green: number, staying: Staying): void {
    if (restingAt[rabbit] !== IN_BURROW) return;
    rested[rabbit] = 1;
    breed(rabbit, green, staying);
  }

  // Each rabbit's own place, 0 to 1, among the rest in what they do one after another: spread by the golden ratio, so no
  // two that came one after the other do it together.
  function turnOf(rabbit: number): number {
    return (id[rabbit]! * 0.618034) % 1;
  }

  // Whether it is the rabbit's time to be home, till the night ends; and whether, having slept, it is its time to be up.
  function bedtime(rabbit: number): boolean {
    return sinceNight >= DAWN_SECONDS + DAY_SECONDS + DUSK_SECONDS * (BED_FROM + turnOf(rabbit) * (BED_LAST - BED_FROM));
  }

  function morning(rabbit: number): boolean {
    return sinceNight >= WAKE_FROM + turnOf(rabbit) * (WAKE_LAST - WAKE_FROM) && !bedtime(rabbit);
  }

  // What it is at that bedtime ends: grazing (between mouthfuls), wanting for grass or water, or a rest, asleep then where
  // it rests unless it is on its way up.
  function turnsIn(rabbit: number): boolean {
    const as = state[rabbit];
    if (as === GRAZING) return munching[rabbit] === 0;
    if (as === RESTING) return restingAt[rabbit] !== IN_BURROW || REST_SECONDS - timer[rabbit]! > DOWN_SECONDS;
    return as === HUNGRY || as === THIRSTY || as === WATCHING || as === COMING || as === WITH_HER || as === GATHERED;
  }

  function graze(rabbit: number): void {
    state[rabbit] = GRAZING;
    target[rabbit] = -1;
    munching[rabbit] = drinking[rabbit] = digging[rabbit] = 0;
    hop[rabbit] = 0;
    under[rabbit] = 0;
    tucked[rabbit] = comingUp[rabbit] = 0;
    covered[rabbit] = scared[rabbit] = running[rabbit] = 0;
    restingAt[rabbit] = ON_ITS_WAY;
  }

  // Whether it is up on the ground and about its day, where a fox could go for it.
  function outside(rabbit: number): boolean {
    const as = state[rabbit];
    if (under[rabbit]! > 0 || !lives(x[rabbit]!, y[rabbit]!)) return false;
    if (as === RESTING) return restingAt[rabbit] === ON_ITS_WAY;
    return as === ARRIVING || as === GRAZING || as === HUNGRY || as === THIRSTY || as === DRINKING || as === DIGGING || as === WARY || as === GATHERED || minding(rabbit);
  }

  // Its own burrow, or with none yet one with room, near enough to hide in from a fox.
  function burrowNear(rabbit: number): number {
    const burrow = home[rabbit]! >= 0 ? home[rabbit]! : roomyBurrow(rabbit);
    const at = meadow.burrows[burrow];
    if (at === undefined || Math.hypot(at.x - x[rabbit]!, at.y - y[rabbit]!) > COVER_REACH || !ways.open(at.x, at.y) || ways.regionOf(at.x, at.y) !== ways.regionOf(x[rabbit]!, y[rabbit]!)) return -1;
    return onFoxSide(rabbit, at.x, at.y) ? -1 : burrow;
  }

  // Whether the fox would be at (px, py) before the rabbit.
  function onFoxSide(rabbit: number, px: number, py: number): boolean {
    return danger !== undefined && Math.hypot(px - danger.x, py - danger.y) < Math.hypot(px - x[rabbit]!, py - y[rabbit]!) + 0.5;
  }

  // From a fox it bolts: down its burrow, or to a bush, a tree or long grass near by, or else away from it in the open.
  function hide(rabbit: number): void {
    state[rabbit] = SHELTERING;
    target[rabbit] = -1;
    munching[rabbit] = drinking[rabbit] = digging[rabbit] = thirsty[rabbit] = 0;
    tucked[rabbit] = comingUp[rabbit] = covered[rabbit] = running[rabbit] = 0;
    scared[rabbit] = 1;
    timer[rabbit] = outAfter(rabbit);
    restingAt[rabbit] = ON_ITS_WAY;
    const burrow = burrowNear(rabbit);
    homing[rabbit] = burrow >= 0 ? 1 : 0;
    if (burrow >= 0) {
      home[rabbit] = burrow;
      [spotX[rabbit], spotY[rabbit]] = [meadow.burrows[burrow]!.x, meadow.burrows[burrow]!.y];
      return;
    }
    const leafy = leafySpot(rabbit, COVER_REACH);
    if (leafy !== undefined) [spotX[rabbit], spotY[rabbit]] = [leafy.x, leafy.y];
    else runOn(rabbit);
  }

  // On from the fox over the open ground: straight away from it, or as near that as it can go.
  function runOn(rabbit: number): void {
    running[rabbit] = 1;
    const from = danger ?? { x: x[rabbit]! - 1, y: y[rabbit]! };
    const away = Math.atan2(y[rabbit]! - from.y, x[rabbit]! - from.x);
    const spot = spotRound(rabbit, x[rabbit]!, y[rabbit]!, RUN_FAR, away);
    [spotX[rabbit], spotY[rabbit]] = spot === undefined ? [x[rabbit]!, y[rabbit]!] : [spot.x, spot.y];
  }

  // A free spot the rabbit can get to `far` from (cx, cy), the way `angle` says or as near that as may be; undefined with none.
  function spotRound(rabbit: number, cx: number, cy: number, far: number, angle: number, free: (px: number, py: number) => boolean = () => true): { x: number; y: number } | undefined {
    const region = ways.regionOf(x[rabbit]!, y[rabbit]!);
    for (let turn = 0; turn < SIDES; turn += 1) {
      const turned = angle + (turn % 2 === 0 ? 1 : -1) * Math.ceil(turn / 2) * ((2 * Math.PI) / SIDES);
      const [px, py] = [cx + far * Math.cos(turned), cy + far * Math.sin(turned)];
      if (lives(px, py) && ways.open(px, py) && ways.regionOf(px, py) === region && free(px, py)) return { x: px, y: py };
    }
    return undefined;
  }

  // How they are with her, at the trust they have.
  function step(): TrustStep {
    return stepAt(TRUST_STEPS, fondness.seconds);
  }

  // Whether it is about her now: running from her, watching her, coming to her or by her.
  function minding(rabbit: number): boolean {
    const as = state[rabbit]!;
    return as === STARTLED || as === WATCHING || as === COMING || as === WITH_HER;
  }

  function toHer(rabbit: number): number {
    return Math.hypot(she!.x - x[rabbit]!, she!.y - y[rabbit]!);
  }

  function faceHer(rabbit: number): void {
    if (she !== undefined) heading[rabbit] = Math.atan2(she.y - y[rabbit]!, she.x - x[rabbit]!);
  }

  // Those near enough to her gather round her, each to its own side of her, clear of the others.
  function gatherRound({ hx, hy, fx, fy }: { hx: number; hy: number; fx: number; fy: number }): void {
    for (let rabbit = 0; rabbit < count; rabbit += 1) {
      const as = state[rabbit];
      const [rx, ry] = [x[rabbit]!, y[rabbit]!];
      if (as !== ARRIVING && as !== GRAZING && as !== WATCHING && as !== STARTLED && as !== COMING && as !== WITH_HER) continue;
      const away = Math.hypot(rx - hx, ry - hy);
      if (!outside(rabbit) || away > GATHERS_WITHIN || Math.hypot(rx - fx, ry - fy) < TOO_NEAR_FOX) continue;
      const free = (px: number, py: number): boolean => {
        for (let other = 0; other < count; other += 1) if (other !== rabbit && state[other] === GATHERED && Math.hypot(spotX[other]! - px, spotY[other]! - py) < SIT_APART) return false;
        return true;
      };
      const angle = Math.atan2(ry - hy, rx - hx);
      let spot = away <= GATHERS_ROUND[0] + SIT_APART && free(rx, ry) ? { x: rx, y: ry } : undefined;
      for (const far of GATHERS_ROUND) spot ??= spotRound(rabbit, hx, hy, far, angle, free);
      if (spot === undefined) continue;
      graze(rabbit);
      state[rabbit] = GATHERED;
      [spotX[rabbit], spotY[rabbit]] = [spot.x, spot.y];
    }
  }

  // Looks at where she is and what she does, once a tick. Rain and a fox come before her: they mind her no more till it is over.
  function lookAtHer(raining: boolean): void {
    const at = her();
    const was = she;
    const there = at === undefined || raining || danger !== undefined ? undefined : { x: at.x, y: at.y, works: at.works, plays: at.plays };
    // With a fox near they mind that, and not what she does; but gathered round her they grow fond of her all the same.
    she = refuge === undefined ? there : undefined;
    walking = she !== undefined && was !== undefined && walks(was, she);
    calm = she === undefined || was === undefined || walking ? 0 : calm + TICK_SECONDS;
    settledDown = calm >= CALM_AFTER && calm - TICK_SECONDS < CALM_AFTER;
    fondness.tick(there, () => {
      for (let rabbit = 0; rabbit < count; rabbit += 1) if (outside(rabbit) && Math.hypot(there!.x - x[rabbit]!, there!.y - y[rabbit]!) <= TRUST_WITHIN) return true;
      return false;
    });
    const { company: most, heeds } = step();
    if (she === undefined || calm < CALM_AFTER || (most === 0 && heeds === 0)) return;
    let [company, comer, soonest] = [0, -1, Infinity];
    for (let rabbit = 0; rabbit < count; rabbit += 1) {
      if (!outside(rabbit)) continue;
      const away = toHer(rabbit);
      if (state[rabbit] === COMING || state[rabbit] === WITH_HER || (heeds > 0 && state[rabbit] === WATCHING)) company += 1;
      if (state[rabbit] !== GRAZING || shy[rabbit]! > 0 || away > NOTICES || thirst[rabbit]! >= THIRSTY_AFTER || bedtime(rabbit)) continue;
      const comes = away - YOUNG_FIRST * (1 - grown[rabbit]!);
      if (comes < soonest) [comer, soonest] = [rabbit, comes];
    }
    if (comer < 0) return;
    if (company < most) come(comer);
    else if (heeds > 0 && company === 0) {
      watch(comer);
      shy[comer] = COMES_AGAIN;
    }
  }

  // What it shows beside her, this long after it came.
  function besideHer(rabbit: number, since: number): number {
    if (cameAt[rabbit] === BONDED) {
      if (since >= SETTLES) return CURLS;
      if (leaping[rabbit] === 0) return since >= FLOPS_AFTER ? FLOPS : 0;
      return LEAPS_AT.some((at) => since >= at && since < at + LEAP_SECONDS) ? LEAPS : 0;
    }
    if (cameAt[rabbit]! < TRUSTING) return since < STANDS_FOR ? STANDS_UP : 0;
    const into = since % GREETS;
    return into < SNIFFS_FOR ? SNIFFS : into < RUBS_TILL ? RUBS : 0;
  }

  function shows(rabbit: number, what: number, before: number): void {
    showing[rabbit] = what;
    shown[rabbit] = what !== 0 && what === before ? shown[rabbit]! + TICK_SECONDS : 0;
  }

  // A place by her, the way `angle` says from her or as near that as may be, clear of the others there.
  function byHer(rabbit: number, angle: number): { x: number; y: number } | undefined {
    return spotRound(rabbit, she!.x, she!.y, step().near, angle, (px, py) => {
      for (let other = 0; other < count; other += 1) if (other !== rabbit && (state[other] === COMING || state[other] === WITH_HER) && Math.hypot(spotX[other]! - px, spotY[other]! - py) < SIT_APART) return false;
      return true;
    });
  }

  // It comes to her: to its own side of her, clear of the others there.
  function come(rabbit: number): void {
    const spot = byHer(rabbit, Math.atan2(y[rabbit]! - she!.y, x[rabbit]! - she!.x));
    if (spot === undefined) {
      shy[rabbit] = COMES_AGAIN;
      return;
    }
    graze(rabbit);
    state[rabbit] = COMING;
    cameAt[rabbit] = TRUST_STEPS.indexOf(step());
    // Near her already, it first stops and looks at her.
    timer[rabbit] = toHer(rabbit) <= CREEP_FROM ? CREEPS_FOR : 0;
    [spotX[rabbit], spotY[rabbit]] = [spot.x, spot.y];
  }

  // Back to its grass from her, to come again in a while.
  function goFromHer(rabbit: number): void {
    graze(rabbit);
    shy[rabbit] = COMES_AGAIN;
  }

  // Whether her walking startles it: near it, or while it is coming to her or by her. One that wants for something, or is on
  // its way home or out of the forest, has more on its mind.
  function startles(rabbit: number): boolean {
    const { scared } = step();
    const as = state[rabbit];
    if (she === undefined || !walking) return false;
    const plays = she.plays === id[rabbit];
    if (scared === 0 && !plays) return false;
    if (as === COMING || as === WITH_HER) return true;
    if (as !== ARRIVING && as !== GRAZING && as !== DRINKING && as !== DIGGING && as !== WATCHING) return false;
    return toHer(rabbit) <= Math.max(plays ? PLAYS_WITHIN : 0, scared * (1 - YOUNG_NEARER * (1 - grown[rabbit]!)));
  }

  // Whether her walking has it freeze and watch her, where it is.
  function heeds(rabbit: number): boolean {
    return walking && (state[rabbit] === GRAZING || state[rabbit] === WATCHING) && toHer(rabbit) <= step().heeds;
  }

  // It stops where it is and watches her.
  function watch(rabbit: number): void {
    graze(rabbit);
    state[rabbit] = WATCHING;
    timer[rabbit] = step().watches;
    hop[rabbit] = 0;
    faceHer(rabbit);
  }

  // It runs a little way from her. It loses nothing by it, and comes back to what it was at of its own accord.
  function startle(rabbit: number): void {
    const { x: hx, y: hy } = she!;
    graze(rabbit);
    state[rabbit] = STARTLED;
    const far = Math.max(she!.plays === id[rabbit] ? PLAYS_RUNS : 0, step().runs * (1 - YOUNG_NEARER * (1 - grown[rabbit]!)));
    const away = Math.atan2(y[rabbit]! - hy, x[rabbit]! - hx);
    const spot = spotRound(rabbit, x[rabbit]!, y[rabbit]!, far, away) ?? { x: x[rabbit]!, y: y[rabbit]! };
    [spotX[rabbit], spotY[rabbit]] = [spot.x, spot.y];
  }

  // The best grass round her feet that it can get to and no other is at; -1 with none, or enough of them there already.
  function grassRoundHer(rabbit: number): number {
    const { grazers, keeps } = step();
    if (she === undefined || calm < CALM_AFTER || grazers === 0 || toHer(rabbit) > NOTICES) return -1;
    const { x: hx, y: hy } = she;
    const away = (cell: number): number => Math.hypot((cell % size) + 0.5 - hx, Math.floor(cell / size) + 0.5 - hy);
    let there = 0;
    for (let other = 0; other < count; other += 1) if (other !== rabbit && target[other]! >= 0 && away(target[other]!) <= ROUND_HER) there += 1;
    if (there >= grazers) return -1;
    const region = ways.regionOf(x[rabbit]!, y[rabbit]!);
    let [best, bestScore] = [-1, -Infinity];
    const reach = Math.ceil(ROUND_HER);
    for (let j = Math.floor(hy) - reach; j <= Math.floor(hy) + reach; j += 1) {
      for (let i = Math.floor(hx) - reach; i <= Math.floor(hx) + reach; i += 1) {
        const cell = j * size + i;
        if (!lives(i, j) || !lives(i + 1, j + 1) || away(cell) > ROUND_HER || away(cell) < Math.max(HER_FEET, keeps) || cell === avoid[rabbit] || taken(rabbit, cell)) continue;
        if (meadow.grass[cell]! <= Math.max(EATEN_DOWN, GRASS_FLOOR) || !ways.open(i + 0.5, j + 0.5) || ways.regionOf(i + 0.5, j + 0.5) !== region) continue;
        const score = meadow.grass[cell]! - FURTHER_COSTS * Math.hypot(i + 0.5 - x[rabbit]!, j + 0.5 - y[rabbit]!);
        if (score > bestScore) [best, bestScore] = [cell, score];
      }
    }
    return best;
  }

  // Out of the rain it bolts: to its burrow, not under water and where it can get to it (homeward), or else to the nearest bush or
  // tree; with none, it sits tight where it is. One already down its burrow stays there.
  function shelter(rabbit: number, homeward = true): void {
    state[rabbit] = SHELTERING;
    target[rabbit] = -1;
    munching[rabbit] = drinking[rabbit] = digging[rabbit] = thirsty[rabbit] = 0;
    tucked[rabbit] = comingUp[rabbit] = 0;
    timer[rabbit] = outAfter(rabbit);
    if (under[rabbit]! > 0) {
      restingAt[rabbit] = IN_BURROW;
      return;
    }
    restingAt[rabbit] = ON_ITS_WAY;
    const burrow = homeward ? meadow.burrows[home[rabbit]!] : undefined;
    if (burrow !== undefined && lives(burrow.x, burrow.y) && ways.open(burrow.x, burrow.y) && ways.regionOf(burrow.x, burrow.y) === ways.regionOf(x[rabbit]!, y[rabbit]!)) {
      homing[rabbit] = 1;
      [spotX[rabbit], spotY[rabbit]] = [burrow.x, burrow.y];
      return;
    }
    homing[rabbit] = 0;
    const leafy = leafySpot(rabbit);
    if (leafy === undefined) sitTight(rabbit);
    else [spotX[rabbit], spotY[rabbit]] = [leafy.x, leafy.y];
  }

  function sitTight(rabbit: number): void {
    state[rabbit] = SHELTERING;
    restingAt[rabbit] = IN_THE_OPEN;
    timer[rabbit] = outAfter(rabbit);
    [spotX[rabbit], spotY[rabbit]] = [x[rabbit]!, y[rabbit]!];
    tucked[rabbit] = 1;
    hop[rabbit] = 0;
  }

  // How long the sun must hold before it comes out: its own time.
  function outAfter(rabbit: number): number {
    return OUT_AFTER + turnOf(rabbit) * OUT_SPREAD;
  }

  // Beside the nearest bush or tree, on the rabbit's side of it as near as may be, clear of the others sheltering;
  // undefined with none it can get to. From a fox it looks only `reach` cells off, not on the fox's side, and long grass hides
  // it too, in among it.
  function leafySpot(rabbit: number, reach = Infinity): { x: number; y: number } | undefined {
    const [rx, ry] = [x[rabbit]!, y[rabbit]!];
    const region = ways.regionOf(rx, ry);
    const leafy: Footprint[] = meadow.still.filter((thing) => thing.shelter === true && lives(thing.x, thing.y));
    for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
      const kind = meadow.flowerKind[plant] as PlantKind;
      const at = { x: meadow.flowerX[plant]!, y: meadow.flowerY[plant]! };
      if (kind === SHRUB || kind === TREE) leafy.push({ ...at, radius: PLANT_SPREAD[kind] });
      else if (kind === LONG_GRASS && reach < Infinity && meadow.flowerGrowth[plant]! >= LONG_ENOUGH) leafy.push({ ...at, radius: -CLEARANCE - BESIDE });
    }
    const off = (thing: Footprint): number => Math.hypot(thing.x - rx, thing.y - ry) - thing.radius;
    leafy.sort((a, b) => off(a) - off(b));
    for (const thing of leafy) {
      if (Math.hypot(thing.x - rx, thing.y - ry) - Math.max(0, thing.radius) > reach) continue;
      if (reach < Infinity && onFoxSide(rabbit, thing.x, thing.y)) continue;
      const side = Math.atan2(ry - thing.y, rx - thing.x);
      const out = thing.radius + CLEARANCE + BESIDE;
      for (let turn = 0; turn < SIDES; turn += 1) {
        // First its own side, then a little to the left and right by turns, on round to the back.
        const angle = side + (turn % 2 === 0 ? 1 : -1) * Math.ceil(turn / 2) * ((2 * Math.PI) / SIDES);
        const [px, py] = [thing.x + out * Math.cos(angle), thing.y + out * Math.sin(angle)];
        if (!ways.open(px, py) || ways.regionOf(px, py) !== region) continue;
        let free = true;
        for (let other = 0; other < count; other += 1) if (other !== rabbit && state[other] === SHELTERING && Math.hypot(spotX[other]! - px, spotY[other]! - py) < SIT_APART) free = false;
        if (free) return { x: px, y: py };
      }
    }
    return undefined;
  }

  // Whether rain sends the rabbit to shelter now. One coming up out of its burrow comes all the way first, never turning
  // about in its mouth; one asleep there sleeps on; one running from a flood runs on.
  function bolts(rabbit: number): boolean {
    const as = state[rabbit];
    if (as === SHELTERING || as === FLEEING || as === CAUGHT || (as === LEAVING && flooded[rabbit] === 1)) return false;
    // Digging this late in the rain, it is digging in out of it.
    if (as === DIGGING && rainedFor >= DIGS_IN_AFTER) return false;
    if ((as !== RESTING && as !== SLEEPING) || restingAt[rabbit] !== IN_BURROW) return true;
    return as === RESTING && REST_SECONDS - timer[rabbit]! > DOWN_SECONDS;
  }

  // One out in a long rain with no burrow makes its home now, unless another is digging one there; with nowhere to, it sits on.
  function digIn(rabbit: number): void {
    for (let other = 0; other < count; other += 1) if (state[other] === DIGGING && living[other] === living[rabbit]) return;
    graze(rabbit);
    if (!makeHome(rabbit)) sitTight(rabbit);
  }

  function goHungry(rabbit: number): void {
    state[rabbit] = HUNGRY;
    content[rabbit] = 0;
    timer[rabbit] = HUNGRY_SECONDS;
    munching[rabbit] = 0;
    lookFor(rabbit, bare);
  }

  // Whether standing water within FLOOD_NEAR of the rabbit is rising, as of the last look.
  function floodNear(rabbit: number): boolean {
    const [rx, ry] = [x[rabbit]!, y[rabbit]!];
    const reach = Math.ceil(FLOOD_NEAR);
    const [cx, cy] = [Math.floor(rx), Math.floor(ry)];
    for (let j = Math.max(0, cy - reach); j <= Math.min(size - 1, cy + reach); j += 1) {
      for (let i = Math.max(0, cx - reach); i <= Math.min(size - 1, cx + reach); i += 1) {
        const cell = j * size + i;
        if (Math.hypot(i + 0.5 - rx, j + 0.5 - ry) > FLOOD_NEAR) continue;
        const deep = meadow.depth[cell]!;
        if (deep > OPEN_BELOW && deep - lastDepth[cell]! >= RISING * FLOOD_LOOK) return true;
      }
    }
    return false;
  }

  // Whether the cell (i, j) is dry ground: no water standing within FLEE_CLEAR cells of it.
  function dryAround(i: number, j: number): boolean {
    for (let n = Math.max(0, j - FLEE_CLEAR); n <= Math.min(size - 1, j + FLEE_CLEAR); n += 1) {
      for (let m = Math.max(0, i - FLEE_CLEAR); m <= Math.min(size - 1, i + FLEE_CLEAR); m += 1) {
        const cell = n * size + m;
        if (meadow.depth[cell]! > OPEN_BELOW / 2 || meadow.open[cell] === 1) return false;
      }
    }
    return true;
  }

  // Off it runs from the rising water: to the highest dry ground near it that it can get to, or, with none, out of the
  // forest by the nearest edge.
  function flee(rabbit: number): void {
    const [rx, ry] = [x[rabbit]!, y[rabbit]!];
    const reached = ways.regionOf(rx, ry);
    const [cx, cy] = [Math.floor(rx), Math.floor(ry)];
    let bestScore = -Infinity;
    let [bx, by] = [-1, -1];
    for (let j = Math.max(0, cy - FLEE_FAR); j <= Math.min(size - 1, cy + FLEE_FAR); j += 1) {
      for (let i = Math.max(0, cx - FLEE_FAR); i <= Math.min(size - 1, cx + FLEE_FAR); i += 1) {
        const [px, py] = [i + 0.5, j + 0.5];
        const away = Math.hypot(px - rx, py - ry);
        if (away > FLEE_FAR || !dryAround(i, j) || !ways.open(px, py) || ways.regionOf(px, py) !== reached) continue;
        const score = meadow.height[j * size + i]! - FLEE_COSTS * away;
        if (score > bestScore) [bestScore, bx, by] = [score, px, py];
      }
    }
    munching[rabbit] = drinking[rabbit] = digging[rabbit] = thirsty[rabbit] = 0;
    target[rabbit] = -1;
    under[rabbit] = 0;
    tucked[rabbit] = comingUp[rabbit] = 0;
    restingAt[rabbit] = ON_ITS_WAY;
    flooded[rabbit] = 1;
    if (bx < 0) {
      leave(rabbit);
      return;
    }
    state[rabbit] = FLEEING;
    [spotX[rabbit], spotY[rabbit]] = [bx, by];
  }

  function remove(rabbit: number): void {
    count -= 1;
    for (const column of columns) column[rabbit] = column[count]!;
    route[rabbit] = route[count]!;
    living[rabbit] = living[count]!;
  }

  // Whether (x, y) is where the forest lives now, round her.
  function lives(px: number, py: number): boolean {
    const { minX, minY, maxX, maxY } = meadow.live;
    return px >= minX && py >= minY && px <= maxX && py <= maxY;
  }

  function tick(): void {
    edge.centreOn(meadow.focus.x, meadow.focus.y);
    const { place } = meadow;
    const raining = meadow.weather === "rain";
    rainedFor = raining ? rainedFor + TICK_SECONDS : 0;
    sinceNight = (meadow.time.seconds + DAWN_SECONDS) % CYCLE_SECONDS;
    [refuge, told] = [raining ? undefined : told, undefined];
    lookAtHer(raining);
    if (refuge !== undefined) gatherRound(refuge);
    lush = lushness(meadow);
    // The rabbits staying, near her and by the place they live in; and each of those places' green.
    let staying = 0;
    const stayingIn = new Map<Place, number>();
    near = 0;
    for (let rabbit = 0; rabbit < count; rabbit += 1) {
      const at = living[rabbit]!;
      if (state[rabbit] === LEAVING || state[rabbit] === CAUGHT) continue;
      if (Math.max(Math.abs(at.x - place.x), Math.abs(at.y - place.y)) <= NEAR_PLACES) staying += 1;
      if (!lives(x[rabbit]!, y[rabbit]!)) continue;
      near += 1;
      stayingIn.set(at, (stayingIn.get(at) ?? 0) + 1);
    }
    const tally: Staying = { near: staying, by: stayingIn };
    const greenIn = new Map<Place, number>();
    for (const at of stayingIn.keys()) greenIn.set(at, gladeGreen(meadow, at));
    const watered = meadow.pools.length > 0;
    if (meadow.pools.length > 0) parched = false;

    const inviting = !parched && (staying === 0 || watered) && meadow.greenedNear(NEAR_PLACES) >= (RABBIT_GREENINGS[staying] ?? Infinity) && (greenIn.get(place) ?? gladeGreen(meadow)) >= (RABBIT_GRASS[staying] ?? Infinity);
    const fed = inviting && count < most ? (fedTicks.get(place) ?? 0) + 1 : 0;
    fedTicks.set(place, fed);
    // None sets out for the glade once the last here is going home to bed: it comes in the morning.
    const late = sinceNight >= DAWN_SECONDS + DAY_SECONDS + DUSK_SECONDS * BED_LAST;
    if (!late && fed >= (staying === 0 ? ARRIVE_AFTER : staying === 1 ? SECOND_AFTER : LATER_AFTER * staying) * TICK_HZ) {
      fedTicks.set(place, 0);
      arrive();
    }
    for (const [at, many] of stayingIn) {
      // The count holds while it rains.
      if (raining) continue;
      const hungry = greenIn.get(at)! < HUNGRY_GRASS * many ? (hungryTicks.get(at) ?? 0) + 1 : 0;
      hungryTicks.set(at, hungry);
      if (hungry < HUNGRY_AFTER * TICK_HZ) continue;
      hungryTicks.set(at, 0);
      for (let rabbit = 0; rabbit < count; rabbit += 1) {
        if (state[rabbit] !== GRAZING || living[rabbit] !== at || !lives(x[rabbit]!, y[rabbit]!)) continue;
        goHungry(rabbit);
        break;
      }
    }
    const waterMoved = meadow.waterChanges !== waterSeen;
    waterSeen = meadow.waterChanges;
    // Every FLOOD_LOOK seconds each rabbit looks whether the water near it is rising.
    floodLook -= 1;
    const looking = floodLook <= 0;
    if (looking) floodLook = Math.round(FLOOD_LOOK * TICK_HZ);

    for (let rabbit = count - 1; rabbit >= 0; rabbit -= 1) {
      lastX[rabbit] = x[rabbit]!;
      lastY[rabbit] = y[rabbit]!;
      lastUnder[rabbit] = under[rabbit]!;
      picked[rabbit] = 0;
      const showed = showing[rabbit]!;
      showing[rabbit] = 0;
      if (!lives(x[rabbit]!, y[rabbit]!)) {
        // Far from her, it keeps still with the forest there; one on its way out is gone.
        if (state[rabbit] === LEAVING) remove(rabbit);
        continue;
      }
      if (state[rabbit] === CAUGHT) continue;
      const at = living[rabbit]!;
      const green = greenIn.get(at) ?? gladeGreen(meadow, at);
      const shared = Math.max(1, stayingIn.get(at) ?? 0);
      const wellFed = green >= FED_GRASS * shared;
      if (grown[rabbit]! < 1) {
        // Sheltering, or minding her, it comes of age only once it is grazing again.
        grown[rabbit] = Math.min(state[rabbit] === SHELTERING || state[rabbit] === GATHERED || minding(rabbit) ? 0.999 : 1, grown[rabbit]! + TICK_SECONDS / GROW_SECONDS);
        // Grown up in an overfull burrow, it finds or digs its own.
        if (grown[rabbit] === 1 && state[rabbit] === GRAZING && homedIn(home[rabbit]!) > BURROW_HOLDS) home[rabbit] = -1;
      }
      const settled = state[rabbit] === GRAZING || state[rabbit] === DRINKING || state[rabbit] === DIGGING || state[rabbit] === RESTING || state[rabbit] === SLEEPING;
      // While it rains, or it has yet to come out after, or it sleeps, or minds her, its needs hold as they were.
      const held = raining || state[rabbit] === SHELTERING || state[rabbit] === SLEEPING || state[rabbit] === WARY || state[rabbit] === GATHERED || minding(rabbit);
      shy[rabbit] = Math.max(0, shy[rabbit]! - TICK_SECONDS);
      if (settled && !held) thirst[rabbit] = thirst[rabbit]! + TICK_SECONDS;
      if (!held) content[rabbit] = settled && green >= HAPPY_GRASS * shared && drank[rabbit] === 1 && thirst[rabbit]! < THIRSTY_AFTER ? content[rabbit]! + TICK_SECONDS : 0;
      if (looking && state[rabbit] !== LEAVING && state[rabbit] !== FLEEING && floodNear(rabbit)) flee(rabbit);
      if (raining && bolts(rabbit)) shelter(rabbit);
      else if (bedtime(rabbit) && turnsIn(rabbit)) {
        if (state[rabbit] === RESTING) state[rabbit] = SLEEPING;
        else goHome(rabbit, SLEEPING);
      } else if (startles(rabbit)) startle(rabbit);
      else if (heeds(rabbit)) watch(rabbit);
      // Bonded, they run from her no more: as she walks on they graze, and come again wherever she stops.
      else if (walking && step().scared === 0) {
        shy[rabbit] = 0;
        if (state[rabbit] === COMING || state[rabbit] === WITH_HER) graze(rabbit);
      }
      switch (state[rabbit]) {
        case ARRIVING:
          if (go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HOP_SPEED) !== MOVING) graze(rabbit);
          break;
        case GRAZING: {
          // Between mouthfuls it sees to its thirst, and, happy a while, to its home.
          if (munching[rabbit] === 0 && thirst[rabbit]! >= THIRSTY_AFTER) {
            getThirsty(rabbit);
            break;
          }
          if (munching[rabbit] === 0 && home[rabbit]! < 0 && content[rabbit]! >= HAPPY_AFTER && makeHome(rabbit)) break;
          // She has stopped near: they leave what they are at for the grass round her, as many as graze there.
          if (settledDown && target[rabbit]! >= 0 && toHer(rabbit) > ROUND_HER && grassRoundHer(rabbit) >= 0) target[rabbit] = -1;
          if (target[rabbit]! < 0) {
            // Nothing in reach left to eat, it eaten down round it: it looks over the whole glade for green.
            const round = grassRoundHer(rabbit);
            const best = round >= 0 ? round : bestGrass(rabbit, (cell) => meadow.grass[cell]!);
            const bare = best >= 0 && meadow.grass[best]! <= Math.max(EATEN_DOWN, GRASS_FLOOR);
            aimAt(rabbit, bare ? bestGrass(rabbit, (cell) => meadow.grass[cell]!, MEADOW_SIZE) : best);
            picked[rabbit] = 1;
            munching[rabbit] = 0;
            timer[rabbit] = 0;
          }
          const cell = target[rabbit]!;
          if (cell < 0) break;
          if (munching[rabbit] === 0) {
            const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HOP_SPEED);
            if (went === STUCK) {
              // No way there, shut in by water or things: it passes that grass over and looks again.
              avoid[rabbit] = cell;
              target[rabbit] = -1;
            }
            if (went !== ARRIVED) break;
            avoid[rabbit] = -1;
            munching[rabbit] = 1;
          }
          meadow.graze(spotX[rabbit]!, spotY[rabbit]!, EAT_RATE * TICK_SECONDS);
          timer[rabbit] = timer[rabbit]! + TICK_SECONDS;
          if (timer[rabbit]! + 1e-6 >= MUNCH_SECONDS || meadow.grass[cell]! <= Math.max(EATEN_DOWN, GRASS_FLOOR)) {
            munching[rabbit] = 0;
            target[rabbit] = -1;
          }
          break;
        }
        case DRINKING: {
          // The water has moved (a pool drying draws back from its edge): it makes for the edge as it is now.
          if (waterMoved && (meadow.nearestWater(x[rabbit]!, y[rabbit]!)?.distance ?? 0) > 0) {
            const spot = drinkingSpot(rabbit);
            if (spot !== undefined && Math.hypot(spot.x - x[rabbit]!, spot.y - y[rabbit]!) > SHORE_MOVED) {
              drinking[rabbit] = 0;
              [spotX[rabbit], spotY[rabbit]] = [spot.x, spot.y];
            }
          }
          if (drinking[rabbit] === 0) {
            const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HOP_SPEED);
            // The water it made for has gone, or something stands in the way: it looks again.
            if (went === STUCK) getThirsty(rabbit);
            if (went !== ARRIVED) break;
            drinking[rabbit] = 1;
            timer[rabbit] = 0;
          }
          // Nose to the water.
          const shore = meadow.nearestWater(x[rabbit]!, y[rabbit]!);
          if (shore !== undefined) heading[rabbit] = Math.atan2(shore.y - y[rabbit]!, shore.x - x[rabbit]!);
          hop[rabbit] = 0;
          timer[rabbit] = timer[rabbit]! + TICK_SECONDS;
          if (timer[rabbit]! + 1e-6 < DRINK_SECONDS) break;
          thirst[rabbit] = 0;
          drank[rabbit] = 1;
          drinking[rabbit] = 0;
          // Home to rest, or, with no home yet, into a burrow with room.
          if (home[rabbit]! < 0) home[rabbit] = roomyBurrow(rabbit);
          if (home[rabbit]! >= 0) goHome(rabbit);
          else graze(rabbit);
          break;
        }
        case THIRSTY: {
          const spot = drinkingSpot(rabbit);
          if (spot !== undefined) {
            thirsty[rabbit] = 0;
            getThirsty(rabbit);
            break;
          }
          timer[rabbit] = timer[rabbit]! - TICK_SECONDS;
          if (timer[rabbit]! <= 0) {
            leave(rabbit);
            break;
          }
          search(rabbit, low, LOOKS_FROM);
          break;
        }
        case DIGGING: {
          if (digging[rabbit] === 0) {
            const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HOP_SPEED);
            if (went === STUCK) graze(rabbit);
            if (went !== ARRIVED) break;
            digging[rabbit] = 1;
            timer[rabbit] = 0;
          }
          hop[rabbit] = 0;
          timer[rabbit] = timer[rabbit]! + TICK_SECONDS;
          if (timer[rabbit]! + 1e-6 < DIG_SECONDS) break;
          digging[rabbit] = 0;
          // Something went in there while it dug: it tries again later.
          if (!meadow.dig(spotX[rabbit]!, spotY[rabbit]!)) {
            graze(rabbit);
            break;
          }
          home[rabbit] = meadow.burrows.length - 1;
          goHome(rabbit);
          break;
        }
        case RESTING: {
          if (restingAt[rabbit] === ON_ITS_WAY) {
            const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HOP_SPEED);
            // No way home: it grazes on.
            if (went === STUCK) graze(rabbit);
            if (went !== ARRIVED) break;
            restingAt[rabbit] = IN_BURROW;
          }
          hop[rabbit] = 0;
          timer[rabbit] = timer[rabbit]! + TICK_SECONDS;
          // Down into its burrow, out of sight, and back up out of it at the end.
          under[rabbit] = Math.max(0, Math.min(1, Math.min(timer[rabbit]!, REST_SECONDS - timer[rabbit]!) / DOWN_SECONDS));
          if (timer[rabbit]! + 1e-6 < REST_SECONDS) break;
          rise(rabbit, green, tally);
          graze(rabbit);
          break;
        }
        case SLEEPING: {
          const up = morning(rabbit);
          if (restingAt[rabbit] === ON_ITS_WAY) {
            const went = up ? STUCK : go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HOME_SPEED);
            // No way home: it sleeps where it is.
            if (went === STUCK) sleepInTheOpen(rabbit);
            if (went === MOVING) break;
            if (went === ARRIVED) restingAt[rabbit] = IN_BURROW;
          }
          hop[rabbit] = 0;
          if (restingAt[rabbit] === IN_THE_OPEN) {
            if (up) graze(rabbit);
            break;
          }
          // All the way down into its burrow, and, its morning come, all the way up again; waking to rain, it stays down out
          // of it.
          if (comingUp[rabbit] === 1) {
            under[rabbit] = Math.max(0, under[rabbit]! - TICK_SECONDS / DOWN_SECONDS);
            if (under[rabbit]! > 0) break;
            rise(rabbit, green, tally);
            graze(rabbit);
          } else if (under[rabbit]! < 1) under[rabbit] = Math.min(1, under[rabbit]! + TICK_SECONDS / DOWN_SECONDS);
          else if (up && raining) {
            rise(rabbit, green, tally);
            shelter(rabbit);
          } else if (up) comingUp[rabbit] = 1;
          break;
        }
        case SHELTERING: {
          // The sun must hold a while before it comes out, so a switch turned back and forth keeps it in.
          timer[rabbit] = raining || (scared[rabbit] === 1 && danger !== undefined) ? outAfter(rabbit) : timer[rabbit]! - TICK_SECONDS;
          const sunny = timer[rabbit]! <= 0;
          // The sun come out by night, one down its burrow sleeps on there.
          if (sunny && under[rabbit] === 1 && comingUp[rabbit] === 0 && bedtime(rabbit)) {
            state[rabbit] = SLEEPING;
            break;
          }
          if (comingUp[rabbit] === 1) {
            under[rabbit] = Math.max(0, under[rabbit]! - TICK_SECONDS / DOWN_SECONDS);
            if (under[rabbit] === 0) graze(rabbit);
            break;
          }
          if (restingAt[rabbit] === ON_ITS_WAY) {
            if (sunny) {
              graze(rabbit);
              break;
            }
            const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, BOLT_SPEED);
            if (running[rabbit] === 1) {
              // Far enough from the fox, it stops there.
              if (went === MOVING) break;
              if (danger !== undefined && Math.hypot(danger.x - x[rabbit]!, danger.y - y[rabbit]!) < RUN_FAR + 1) runOn(rabbit);
              else {
                sitTight(rabbit);
                running[rabbit] = 0;
              }
              break;
            }
            if (went === ARRIVED) covered[rabbit] = scared[rabbit]!;
            // Its way home cut off, it makes for a bush or tree; that cut off too, it sits where it is.
            if (went === STUCK && homing[rabbit] === 1) shelter(rabbit, false);
            else if (went === STUCK || (went === ARRIVED && homing[rabbit] === 0)) sitTight(rabbit);
            if (went !== ARRIVED || homing[rabbit] === 0) break;
            restingAt[rabbit] = IN_BURROW;
          }
          hop[rabbit] = 0;
          if (restingAt[rabbit] === IN_BURROW && under[rabbit]! < 1) under[rabbit] = Math.min(1, under[rabbit]! + TICK_SECONDS / DOWN_SECONDS);
          else if (sunny && restingAt[rabbit] === IN_BURROW) comingUp[rabbit] = 1;
          else if (sunny) graze(rabbit);
          else if (looking && rainedFor >= DIGS_IN_AFTER && restingAt[rabbit] === IN_THE_OPEN && home[rabbit]! < 0) digIn(rabbit);
          break;
        }
        case WARY:
          hop[rabbit] = 0;
          if (danger === undefined) graze(rabbit);
          else heading[rabbit] = Math.atan2(danger.y - y[rabbit]!, danger.x - x[rabbit]!);
          break;
        case GATHERED:
          if (refuge === undefined) graze(rabbit);
          else if (go(rabbit, spotX[rabbit]!, spotY[rabbit]!, GATHER_SPEED) !== MOVING) {
            hop[rabbit] = 0;
            heading[rabbit] = Math.atan2(refuge.fy - y[rabbit]!, refuge.fx - x[rabbit]!);
          }
          break;
        case STARTLED:
          if (go(rabbit, spotX[rabbit]!, spotY[rabbit]!, BOLT_SPEED) === MOVING) break;
          if (step().watches > 0) watch(rabbit);
          else graze(rabbit);
          break;
        case WATCHING:
          faceHer(rabbit);
          timer[rabbit] = timer[rabbit]! - TICK_SECONDS;
          if (timer[rabbit]! <= 0) graze(rabbit);
          break;
        case COMING: {
          if (she === undefined) {
            graze(rabbit);
            break;
          }
          const { stops } = step();
          const creeping = stops > 0 && toHer(rabbit) <= CREEP_FROM;
          // It stops only as a hop lands, and stands there watching her.
          if (creeping) timer[rabbit] = timer[rabbit]! + TICK_SECONDS;
          if (creeping && timer[rabbit]! > CREEPS_FOR + 1e-6 && hop[rabbit] === 0) {
            faceHer(rabbit);
            if (cameAt[rabbit]! < TRUSTING) shows(rabbit, STANDS_UP, showed);
            if (timer[rabbit]! + 1e-6 >= CREEPS_FOR + stops) timer[rabbit] = 0;
            break;
          }
          const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, creeping ? CREEPS : HOP_SPEED);
          if (went === STUCK) goFromHer(rabbit);
          if (went !== ARRIVED) break;
          state[rabbit] = WITH_HER;
          timer[rabbit] = 0;
          if (cameAt[rabbit] === BONDED) welcomes += 1;
          leaping[rabbit] = welcomes % 2;
          hop[rabbit] = 0;
          faceHer(rabbit);
          break;
        }
        case WITH_HER:
          if (she === undefined) {
            graze(rabbit);
            break;
          }
          timer[rabbit] = timer[rabbit]! + TICK_SECONDS;
          if (timer[rabbit]! >= step().stays) {
            goFromHer(rabbit);
            break;
          }
          shows(rabbit, besideHer(rabbit, timer[rabbit]!), showed);
          break;
        case HUNGRY: {
          if (wellFed) {
            graze(rabbit);
            break;
          }
          timer[rabbit] = timer[rabbit]! - TICK_SECONDS;
          if (timer[rabbit]! <= 0) {
            leave(rabbit);
            break;
          }
          search(rabbit, bare, SNIFFS_AT);
          break;
        }
        case FLEEING: {
          const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HOP_SPEED);
          // The water has cut it off from where it ran to: it looks again.
          if (went === STUCK) flee(rabbit);
          if (went !== ARRIVED) break;
          flooded[rabbit] = 0;
          // In the rain it sits tight on the dry ground it ran to, rather than run back by the water.
          if (raining) sitTight(rabbit);
          else graze(rabbit);
          break;
        }
        case LEAVING: {
          // On out of the forest by the nearest edge, where it is gone; run out by a flood with no way round the
          // water, it wades straight there. If she has walked on meanwhile, it is gone once out of her sight, and makes
          // for the edge as it is now if it is not.
          if (edge.beyond(x[rabbit]!, y[rabbit]!, 1)) {
            remove(rabbit);
            break;
          }
          const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, LEAVE_SPEED);
          if (went === MOVING || (went === STUCK && flooded[rabbit] === 1 && !hopTo(rabbit, spotX[rabbit]!, spotY[rabbit]!, LEAVE_SPEED))) break;
          if (wentBy[rabbit] !== edge.moves && !edge.beyond(x[rabbit]!, y[rabbit]!)) {
            leave(rabbit);
            break;
          }
          remove(rabbit);
          break;
        }
      }
    }
    if (looking) lastDepth.set(meadow.depth);
  }

  return {
    get count() {
      return count;
    },
    id,
    x,
    y,
    lastX,
    lastY,
    heading,
    state,
    target,
    munching,
    picked,
    hop,
    thirst,
    drinking,
    thirsty,
    digging,
    home,
    under,
    lastUnder,
    spotX,
    spotY,
    grown,
    flooded,
    tucked,
    showing,
    shown,
    cameAt,
    comeRound(rabbit, angle) {
      const spot = she === undefined || state[rabbit] !== COMING ? undefined : byHer(rabbit, angle);
      if (spot !== undefined) [spotX[rabbit], spotY[rabbit]] = [spot.x, spot.y];
    },
    covered,
    aloft,
    beware(fx, fy, reach) {
      danger = { x: fx, y: fy };
      for (let rabbit = 0; rabbit < count; rabbit += 1) {
        if (state[rabbit] === WARY || state[rabbit] === GATHERED || !outside(rabbit) || Math.hypot(x[rabbit]! - fx, y[rabbit]! - fy) > reach) continue;
        graze(rabbit);
        thirsty[rabbit] = 0;
        state[rabbit] = WARY;
        heading[rabbit] = Math.atan2(fy - y[rabbit]!, fx - x[rabbit]!);
      }
    },
    bolt(fx, fy, frozen = -1) {
      danger = { x: fx, y: fy };
      for (let rabbit = 0; rabbit < count; rabbit += 1) if (state[rabbit] === WARY && id[rabbit] !== frozen) hide(rabbit);
    },
    allClear() {
      danger = undefined;
    },
    gather(at, fox) {
      told = { hx: at.x, hy: at.y, fx: fox.x, fy: fox.y };
    },
    outside: (rabbit) => outside(rabbit),
    exposed: (rabbit) => burrowNear(rabbit) < 0 && leafySpot(rabbit, COVER_REACH) === undefined,
    indexOf(wanted) {
      for (let rabbit = 0; rabbit < count; rabbit += 1) if (id[rabbit] === wanted) return rabbit;
      return -1;
    },
    caught(rabbit) {
      graze(rabbit);
      thirsty[rabbit] = flooded[rabbit] = 0;
      state[rabbit] = CAUGHT;
      wayFor[rabbit] = -1;
    },
    carry(rabbit, px, py, facing, up) {
      [lastX[rabbit], lastY[rabbit]] = [x[rabbit]!, y[rabbit]!];
      [x[rabbit], y[rabbit], heading[rabbit], aloft[rabbit]] = [px, py, facing, up];
    },
    take: remove,
    within(px, py, reach) {
      let many = 0;
      for (let rabbit = 0; rabbit < count; rabbit += 1) if (state[rabbit] !== LEAVING && state[rabbit] !== CAUGHT && Math.hypot(x[rabbit]! - px, y[rabbit]! - py) <= reach) many += 1;
      return many;
    },
    denned(there) {
      dens = there;
    },
    get near() {
      return near;
    },
    get lushness() {
      return lush;
    },
    get trust() {
      return fondness.seconds;
    },
    get hungry() {
      let hungry = 0;
      for (let rabbit = 0; rabbit < count; rabbit += 1) if (flooded[rabbit] === 0 && lives(x[rabbit]!, y[rabbit]!) && (state[rabbit] === HUNGRY || state[rabbit] === THIRSTY || state[rabbit] === LEAVING)) hungry += 1;
      return hungry;
    },
    most,
    tick,
    crowdIn: (at, on) => (count < most ? enter(at, on, GRAZING) : -1),
    growFond: (to) => fondness.startOver(to),
    reset(fresh) {
      random = mulberry32(fresh);
      count = 0;
      lush = 0;
      near = 0;
      fedTicks = new WeakMap();
      hungryTicks = new WeakMap();
      bredAt = new WeakMap();
      parched = false;
      danger = refuge = told = undefined;
      she = undefined;
      walking = false;
      settledDown = false;
      calm = welcomes = 0;
      fondness.startOver();
      lastDepth.set(meadow.depth);
      floodLook = 0;
    },
  };
}

function pointOf({ x, y }: { x: number; y: number }): [number, number] {
  return [x, y];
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

// How far (px, py) is from the line from (ax, ay) to (bx, by).
function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
