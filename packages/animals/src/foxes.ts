import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import type { Meadow } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";
import { createRegard, type Her } from "./fondness.ts";
import { CAUGHT, type Rabbits } from "./rabbits.ts";
import { createWays } from "./ways.ts";

// The foxes (ADR-0040 D8, ADR-0046 D7; Mick, voice.note_a537e28a3ef3: "we don't want to show violence. But we want to show
// nature in its full form"). They come only once the rabbits are many, too many for her to know one by one (FOX_COMES;
// voice.note_3c5c4c951297), a mother and her cubs, and den near where the food is (voice.note_4a3fb9ed825c), out of her sight as
// they make it. As the ground she grows moves on, a new crowd of rabbits brings a family of its own there.
//
// A fox works as a rabbit does: it has its hunger, and hunts only when hungry, which is not often (voice.note_4036457d8eb3).
// It comes out by day in the dry and stalks the rabbits. They warn first: they stop, thump and stare at it. Then it runs.
// A rabbit with cover near is safe in it before the fox is there (rabbits.ts), so a healthy forest guards them; but now and then
// one stays frozen, staring, as the others run, and cover near does not save it. One caught is caught in plain sight, is
// still, and is carried home. No blood, no struggle. When the rabbits are few the
// family leaves (voice.note_6185b30b13a2), and it never takes one that would leave fewer than FOX_LEAVES, so their
// numbers rise and fall and never crash.
//
// The first hunt of a forest is a scene (ADR-0046 D7, his idea, voice.note_519b46d48981), once: the fox drops the rabbit just
// before its den, the cubs come out hungry, and the forest waits for her tap to give it to them, or goes on without one
// after a while. All of it is told here, tick by tick, and nothing in it waits on how it is shown (hands' fox-scene.ts).
//
// That scene is the one hunt near her. After it no fox hunts close to her (ADR-0052 D6; Mick, voice.note_8a86f66474a1: "the foxes
// should be too scared to hunt close to her ... or if they tried, she would shoo them away"): none goes for a rabbit there, and a hunt
// that comes near her ends. Now and then one tries, and stops as she sees it; she runs at it (hands' work.ts), and it runs home
// with nothing. Away from her she does nothing, and nature takes its course. The rabbits near her gather round her while a fox is about.
export const FOX_COMES = 7;
export const COMES_AFTER = 15;
// A family leaves once no more rabbits than this live round its den, held for LEAVES_AFTER seconds.
export const FOX_LEAVES = 4;
const LEAVES_AFTER = 10;
// How far from its den a fox looks for rabbits, in cells; and the most families at once, on the whole map.
export const FEEDS_WITHIN = 18;
export const FAMILIES_MOST = 4;
export const CUBS = 3;
// Hungry this long after it last ate, in seconds; a new family SETTLES before its first hunt; and after a hunt that caught
// nothing it rests before the next.
export const HUNGRY_AFTER = 300;
const SETTLES = 25;
const RESTS = 70;
// The grown rabbit it goes for freezes, rather than run, by this much more of a chance for each hunt since it last ate that
// caught nothing: never on the first, so most get away, and surely in the end, so a glade full of cover still feeds a fox.
const FREEZES = 0.2;
// It stops WATCHES cells from a rabbit, which every rabbit within WARY_WITHIN of it sees, for WARN_SECONDS: the warning.
export const WATCHES = 4.6;
const WARY_WITHIN = 7;
export const WARN_SECONDS = 2.5;
// Then it runs, a moment after they do, and leaps from POUNCES away, in LEAP_SECONDS. It gives up after DASH_MOST.
const AFTER_THEM = 0.5;
const POUNCES = 1.3;
export const LEAP_SECONDS = 0.5;
const DASH_MOST = 7;
const HOLDS = 1.4;
const LOOKS_ABOUT = 2.2;
// Speeds, in cells a second.
export const STALK_SPEED = 1.2;
export const DASH_SPEED = 5.6;
export const TROT_SPEED = 1.75;
// The den: its mouth looks to the camera, down her screen; a fox stands at its door this far out from its middle, and goes in
// or out in DOOR_SECONDS. In its mouth a rabbit hangs this far before it, this high.
export const DEN_FACES = Math.PI / 4;
export const DOOR = 1.45;
const DOOR_SECONDS = 1;
export const MOUTH_BEFORE = 0.72;
export const MOUTH_HIGH = 0.24;
const DEN_ROOM = 1.1;
const DEN_YARD = 0.7;
// Nor on a slope steeper than this from side to side of it, in cells.
const DEN_EVEN = 0.4;
// It is made this many cells from the middle of the rabbits.
const DEN_NEAREST = 7;
const DEN_FURTHEST = 15;
// Now and then, fed and by day, the cubs come out before the den.
const PEEK_EVERY = 50;
const PEEK_FOR = 12;
// The scene: she must be this near the rabbit, the first hunt then waiting for her; and each phase's seconds. She has
// GIVE_AFTER seconds to tap.
const SEEN_WITHIN = 9;
// Her safe space, once the scene has been (contracts 4.10 and 4.11): no fox hunts within SAFE_WITHIN cells of her, nor sets out for a rabbit
// there, or MARGIN more. One TRIES_EVERY seconds at the soonest tries for a rabbit within TRIES_FOR of her: SEEN_AT cells from her
// it stops, seen, for as long as she takes to run up to within STARTS_AT of it, or SHOO_SECONDS, and runs home at HURRIES.
export const SAFE_WITHIN = 5;
const MARGIN = 0.5;
export const TRIES_EVERY = 360;
const TRIES_FOR = 4.5;
const SEEN_AT = 5.5;
const STARTS_AT = 3.2;
const SHOO_SECONDS = 1.8;
const STOPS_FOR = 0.5;
const HURRIES = 3.4;
// She runs on after it this long as it goes.
const SHOOS_ON = 0.8;
// It rests this long after a hunt that she, or being near her, put an end to.
const RESTS_NEAR_HER = 30;
// Hungry this long after it last ate, in seconds, it tries near her only with none to be had away from her.
const STARVING = 2 * HUNGRY_AFTER;
// A fox this near her, in cells, has the rabbits near her gather round her (contract 4.12).
const ABOUT_WITHIN = 11;
// How fond of her the foxes are (contract 4.13, ADR-0052 D5, D6; Mick, voice.note_9806dcd2cfdc: "the foxes grow to like her as well"): the
// seconds she has idled with one out within FOND_WITHIN cells of her (fondness.ts). Told only by how they come to see her, by
// day, when they are not hunting. Hunts near her there are none, however fond.
//   from     the fondness it begins at, in seconds
//   keeps    how far from her one comes to sit, in cells
//   stays    how long it sits there, in seconds
//   leaves   how near she may walk before it goes home, in cells
//   guarded  whether the rabbits near her still gather round her as it comes
export interface FoxFondStep {
  readonly from: number;
  readonly keeps: number;
  readonly stays: number;
  readonly leaves: number;
  readonly guarded: boolean;
}
export const FOX_FOND_STEPS: readonly FoxFondStep[] = [
  { from: 0, keeps: 7.5, stays: 14, leaves: 5.5, guarded: true },
  { from: 100, keeps: 4.5, stays: 22, leaves: 2.5, guarded: false },
  { from: 240, keeps: 2, stays: 32, leaves: 0, guarded: false },
];
const FOND_WITHIN = 10;
// One comes this long after its last visit, in seconds, from a den no further off than this; gives up after VISIT_MOST; and comes along
// after her once she has gone this far.
const VISITS_EVERY = 75;
const VISITS_WITHIN = 24;
const VISIT_MOST = 75;
const COMES_ALONG = 1.5;
// A rabbit put down lies this way, aslant on her screen so it plainly lies and does not stand; held up, it comes round to go
// crosswise, by the time it is this high.
const LIES = Math.PI * 0.42;
const HELD = Math.PI * 0.75;
const LEVEL = 0.2;
export const DROP = 3.1;
export const GIVE_AFTER = 12;
const LASTS = { drop: 2, cubs: 3.6, ask: GIVE_AFTER, give: 2.8, take: 2.6, thanks: 3, others: 3 } as const;

export const DENNED = 0;
export const STALKING = 1;
export const WATCHING = 2;
export const DASHING = 3;
export const POUNCING = 4;
export const HOLDING = 5;
export const CARRYING = 6;
export const SEARCHING = 7;
export const TROTTING_HOME = 8;
export const GOING_IN = 9;
export const COMING_OUT = 10;
export const LEAVING = 11;
export const SITTING = 12;
// Seen near her, stopped, looking at her; and come to see her, or sitting near her.
export const SHOOED = 13;
export const VISITING = 14;
export type FoxState = typeof SHOOED | typeof VISITING | typeof DENNED | typeof STALKING | typeof WATCHING | typeof DASHING | typeof POUNCING | typeof HOLDING | typeof CARRYING | typeof SEARCHING | typeof TROTTING_HOME | typeof GOING_IN | typeof COMING_OUT | typeof LEAVING | typeof SITTING;

export type ScenePhase = "warning" | "hunt" | "caught" | "carry" | "drop" | "cubs" | "ask" | "give" | "take" | "thanks" | "others";

interface Going {
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  heading: number;
}

export interface Cub extends Readonly<Going> {
  // How far out of the den it is, 0 in it to 1 before it; and a tick ago.
  readonly out: number;
  readonly lastOut: number;
}

export interface Fox extends Readonly<Going> {
  readonly id: number;
  // The middle of its den's mound.
  readonly den: { readonly x: number; readonly y: number };
  readonly state: FoxState;
  // Seconds it has been so; seconds since it last ate; and the id of the rabbit it hunts or carries, -1 for none.
  readonly since: number;
  readonly hunger: number;
  readonly prey: number;
  // 1 in its den, out of sight, 0 out of it, and between in its mouth; and a tick ago.
  readonly under: number;
  readonly lastUnder: number;
  readonly cubs: readonly Cub[];
}

export interface FoxScene {
  readonly phase: ScenePhase;
  // Seconds into the phase, and how long it lasts (undefined while the fox runs it).
  readonly since: number;
  readonly lasts: number | undefined;
  readonly fox: Fox;
  // Where the rabbit is, or lay.
  readonly rabbit: { readonly x: number; readonly y: number };
}

export interface FoxesOptions {
  seed?: number;
  // Whether the first hunt is the scene: always in the game; a test of plain hunts may turn it off.
  story?: boolean;
  // Whether she can watch it now: the first hunt waits till she can.
  audience?: () => boolean;
  // Where she is, asked each tick; undefined while an event has her. With none, hers is no forest of theirs: they hunt everywhere.
  her?: () => Her | undefined;
}

export interface Foxes {
  readonly foxes: readonly Fox[];
  // Every den made in this forest, lived in or not, by its mound's middle.
  readonly dens: ReadonlyArray<{ readonly x: number; readonly y: number }>;
  // The first hunt's scene while it plays.
  readonly scene: FoxScene | undefined;
  // How many rabbits foxes have taken in this forest.
  readonly taken: number;
  // The fox that has tried near her, for her to run at, while she does.
  readonly shooing: Fox | undefined;
  // How fond of her they are, in seconds (FOX_FOND_STEPS).
  readonly fondness: number;
  tick(): void;
  // Her tap: gives the rabbit to the cubs. Whether the scene was asking for it.
  give(): boolean;
  reset(seed: number): void;
  // For the performance harness only, never her play: a family out before its den at (x, y).
  crowdIn(x: number, y: number): void;
  // For tests and picture checks only, never her play: they are this fond of her, as if she had idled near them so long.
  growFond(seconds: number): void;
}

interface Den {
  x: number;
  y: number;
}

interface LiveCub extends Going {
  out: number;
  lastOut: number;
}

interface LiveFox extends Going {
  id: number;
  den: Den;
  state: FoxState;
  since: number;
  hunger: number;
  rests: number;
  few: number;
  prey: number;
  // Hunts since it last ate that ran at a rabbit and caught none; and the rabbit frozen before it now, by its id, or -1.
  missed: number;
  frozen: number;
  under: number;
  lastUnder: number;
  off: boolean;
  // Whether it is out to try near her, out to see her, or on its way home from her in a hurry.
  tries: boolean;
  visits: boolean;
  hurries: boolean;
  // Whether it is her shooing it that sends it home.
  shooed: boolean;
  // Seconds till it comes to see her again; how long it has sat there; and where, and where she was as it chose that.
  calls: number;
  sat: number;
  seat: { x: number; y: number; byX: number; byY: number } | undefined;
  cubs: LiveCub[];
  way: { toX: number; toY: number; changes: number; points: number[] } | undefined;
  trail: { x: number; y: number; heading: number }[];
}

const OUT = { x: Math.cos(DEN_FACES), y: Math.sin(DEN_FACES) };
const SIDE = { x: -OUT.y, y: OUT.x };
// A point before a den: this far out of its mouth, this far to the side (above 0 the screen's left).
export function before(den: { x: number; y: number }, out: number, side = 0): { x: number; y: number } {
  return { x: den.x + OUT.x * out + SIDE.x * side, y: den.y + OUT.y * out + SIDE.y * side };
}
// Where each cub stands before the den, and where the mother sits.
const CUB_SPOTS = [[1.95, 0.5], [2.15, 0], [1.95, -0.5]] as const;
export const SITS = [2.1, -1.5] as const;
// Where the cubs take the rabbit.
const GIVEN = 2.45;
// How many places round her a fox looks over for one to sit in.
const SEATS = 12;
// Nor in its den's mouth, where it would hardly be seen.
const CLEAR_OF_DEN = 2.4;

export function createFoxes(meadow: Meadow, rabbits: Rabbits, { seed = 1, story = true, audience = () => true, her = () => undefined }: FoxesOptions = {}): Foxes {
  const ways = createWays(meadow);
  const edge = forestEdge(meadow.size);
  let random = mulberry32(seed ^ 0x5bd1e995);
  let foxes: LiveFox[] = [];
  let dens: Den[] = [];
  let nextId = 1;
  let many = 0;
  let taken = 0;
  // The first hunt's scene has been: there is no other. And the one playing.
  let told = !story;
  let scene: { phase: ScenePhase; since: number; fox: LiveFox; rabbit: { x: number; y: number } } | undefined;
  // How they are with her; where she is, or was last if an event has her now; and seconds till one may try near her.
  const regard = createRegard(FOX_FOND_STEPS, her);
  let safe: { x: number; y: number } | undefined;
  let untried = 0;
  rabbits.denned((x, y, radius) => dens.some((den) => Math.hypot(den.x - x, den.y - y) < DEN_ROOM + radius || near(before(den, 2.2), x, y) < DEN_YARD + radius));

  const near = (at: { x: number; y: number }, x: number, y: number): number => Math.hypot(at.x - x, at.y - y);
  const lives = (x: number, y: number): boolean => x >= meadow.live.minX + 1 && y >= meadow.live.minY + 1 && x <= meadow.live.maxX - 1 && y <= meadow.live.maxY - 1;
  const daytime = (): boolean => meadow.time.phase === "day" && meadow.weather === "clear";
  const hunting = (fox: LiveFox): boolean => fox.state >= STALKING && fox.state <= CARRYING;

  // Whether (x, y) is within `reach` cells of her, once the first hunt's scene has been.
  const byHer = (x: number, y: number, reach: number): boolean => told && scene === undefined && safe !== undefined && near(safe, x, y) <= reach;

  // Where a family makes its den: near the rabbits round (cx, cy), on dry free ground a fox can get to them from, out of her
  // sight; an old den there is lived in again.
  function denSite(cx: number, cy: number): Den | undefined {
    const region = ways.regionOf(cx, cy);
    const reached = (at: { x: number; y: number }): boolean => ways.open(at.x, at.y) && ways.regionOf(at.x, at.y) === region;
    const suits = (den: Den): boolean => edge.beyond(den.x, den.y) && lives(den.x - 2, den.y - 2) && lives(den.x + 4, den.y + 4) && reached(before(den, DOOR)) && reached(before(den, DROP));
    const old = dens.find((den) => near(den, cx, cy) <= DEN_FURTHEST && suits(den) && foxes.every((fox) => fox.den !== den));
    if (old !== undefined) return old;
    let best: Den | undefined;
    let bestAway = Infinity;
    for (let tries = 0; tries < 160; tries += 1) {
      const [turn, away] = [random() * Math.PI * 2, DEN_NEAREST + random() * (DEN_FURTHEST - DEN_NEAREST)];
      const den = { x: cx + away * Math.cos(turn), y: cy + away * Math.sin(turn) };
      const round = [[1, 0], [-1, 0], [0, 1], [0, -1], [1.5, 1.5]].map(([dx, dy]) => meadow.heightAt(den.x + dx!, den.y + dy!));
      if (Math.max(...round) - Math.min(...round) > DEN_EVEN) continue;
      if (away >= bestAway || !suits(den) || !meadow.fits(den.x, den.y, DEN_ROOM)) continue;
      if (![1.6, 2.2, DROP].every((out) => { const at = before(den, out); return meadow.fits(at.x, at.y, DEN_YARD); })) continue;
      [best, bestAway] = [den, away];
    }
    if (best !== undefined) dens.push(best);
    return best;
  }

  function family(den: Den): LiveFox {
    const inside = (): Going => ({ x: den.x, y: den.y, lastX: den.x, lastY: den.y, heading: DEN_FACES });
    const fox: LiveFox = { ...inside(), id: nextId, den, state: DENNED, since: 0, hunger: HUNGRY_AFTER - SETTLES, rests: 0, few: 0, prey: -1, missed: 0, frozen: -1, under: 1, lastUnder: 1, off: false, tries: false, visits: false, hurries: false, shooed: false, calls: VISITS_EVERY / 3, sat: 0, seat: undefined, cubs: Array.from({ length: CUBS }, () => ({ ...inside(), out: 0, lastOut: 0 })), way: undefined, trail: [] };
    nextId += 1;
    foxes.push(fox);
    return fox;
  }

  function come(): void {
    many = rabbits.near >= FOX_COMES ? many + 1 : 0;
    if (many < COMES_AFTER * TICK_HZ || foxes.length >= FAMILIES_MOST || foxes.some(hunting) || meadow.ticks % (5 * TICK_HZ) !== 0) return;
    let [cx, cy, here] = [0, 0, 0];
    for (let k = 0; k < rabbits.count; k += 1) {
      if (!lives(rabbits.x[k]!, rabbits.y[k]!)) continue;
      [cx, cy, here] = [cx + rabbits.x[k]!, cy + rabbits.y[k]!, here + 1];
    }
    if (here === 0) return;
    [cx, cy] = [cx / here, cy / here];
    if (rabbits.within(cx, cy, FEEDS_WITHIN) < FOX_COMES || foxes.some((fox) => near(fox.den, cx, cy) < FEEDS_WITHIN)) return;
    const den = denSite(cx, cy);
    if (den !== undefined) family(den);
  }

  function become(fox: LiveFox, state: FoxState): void {
    [fox.state, fox.since, fox.way] = [state, 0, undefined];
  }

  // Toward (tx, ty), round what is in the way: "there" once there, "stuck" with no way.
  function walk(fox: LiveFox, tx: number, ty: number, speed: number): "there" | "going" | "stuck" {
    if (fox.way === undefined || fox.way.changes !== meadow.changes || Math.hypot(fox.way.toX - tx, fox.way.toY - ty) > 0.3) {
      const points = ways.way(fox.x, fox.y, tx, ty);
      if (points === undefined) return "stuck";
      fox.way = { toX: tx, toY: ty, changes: meadow.changes, points };
    }
    let left = speed * TICK_SECONDS;
    const { points } = fox.way;
    while (points.length > 0 && left > 0) {
      const [px, py] = [points[0]!, points[1]!];
      const away = Math.hypot(px - fox.x, py - fox.y);
      if (away > 1e-6) fox.heading = Math.atan2(py - fox.y, px - fox.x);
      if (away <= left) {
        [fox.x, fox.y] = [px, py];
        points.splice(0, 2);
        left -= away;
      } else {
        fox.x += ((px - fox.x) / away) * left;
        fox.y += ((py - fox.y) / away) * left;
        left = 0;
      }
    }
    return points.length === 0 ? "there" : "going";
  }

  const tooFew = (fox: LiveFox): boolean => rabbits.within(fox.den.x, fox.den.y, FEEDS_WITHIN) <= FOX_LEAVES;

  // The rabbit it goes for: out where it can get to it, one with no cover near before any other, then the nearest. For the
  // scene it must be grown, and where she can see it. After it, away from her; or, trying, close to her.
  function preyFor(fox: LiveFox, tries = false): number {
    if (tooFew(fox)) return -1;
    const door = before(fox.den, DOOR);
    const region = ways.regionOf(door.x, door.y);
    let best = -1;
    let bestAway = Infinity;
    for (let k = 0; k < rabbits.count; k += 1) {
      const [x, y] = [rabbits.x[k]!, rabbits.y[k]!];
      const away = near(fox.den, x, y);
      if (away > FEEDS_WITHIN || !rabbits.outside(k) || ways.regionOf(x, y) !== region) continue;
      if (!told && (rabbits.grown[k]! < 1 || near(meadow.focus, x, y) > SEEN_WITHIN)) continue;
      if (tries !== byHer(x, y, tries ? TRIES_FOR : SAFE_WITHIN + MARGIN)) continue;
      const cost = away + (rabbits.exposed(k) ? 0 : 1000);
      if (cost < bestAway) [best, bestAway] = [k, cost];
    }
    return best;
  }

  // It sets off home with nothing, and they are safe again.
  function callOff(fox: LiveFox): void {
    rabbits.allClear();
    fox.prey = -1;
    fox.tries = false;
    fox.rests = RESTS;
    if (scene !== undefined && scene.fox === fox) scene = undefined;
    become(fox, TROTTING_HOME);
  }

  // Out of its den, once it is out, for the rabbit k.
  function setOut(fox: LiveFox, k: number): void {
    fox.prey = rabbits.id[k]!;
    become(fox, COMING_OUT);
  }

  // Whether it may try near her now, she there to see to it, and not from a den at her feet.
  const mayTry = (fox: LiveFox): boolean => untried <= 0 && regard.she !== undefined && told && regard.off(fox.den.x, fox.den.y) > SAFE_WITHIN + 2;

  // Where it sits near her: on its own side of her, or as near that as it can get to; undefined with nowhere.
  function seatNear(fox: LiveFox): LiveFox["seat"] {
    const { x, y } = regard.she!;
    const door = before(fox.den, DOOR);
    const region = ways.regionOf(door.x, door.y);
    const from = fox.under > 0 ? door : fox;
    const side = Math.atan2(from.y - y, from.x - x);
    for (let k = 0; k < SEATS; k += 1) {
      const turned = side + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * ((2 * Math.PI) / SEATS);
      const [sx, sy] = [x + regard.step.keeps * Math.cos(turned), y + regard.step.keeps * Math.sin(turned)];
      if (lives(sx, sy) && ways.open(sx, sy) && ways.regionOf(sx, sy) === region && near(fox.den, sx, sy) > CLEAR_OF_DEN) return { x: sx, y: sy, byX: x, byY: y };
    }
    return undefined;
  }

  // Home from seeing her, in a hurry if she came too near.
  function goFromHer(fox: LiveFox, hurries: boolean): void {
    [fox.visits, fox.hurries, fox.calls, fox.seat] = [false, hurries, VISITS_EVERY, undefined];
    become(fox, TROTTING_HOME);
  }

  function hold(fox: LiveFox, k: number): void {
    const [x, y] = [fox.x + Math.cos(fox.heading) * MOUTH_BEFORE, fox.y + Math.sin(fox.heading) * MOUTH_BEFORE];
    rabbits.carry(k, x, y, fox.heading + Math.PI / 2, MOUTH_HIGH);
    if (scene !== undefined) scene.rabbit = { x, y };
  }

  function eat(fox: LiveFox): void {
    const k = rabbits.indexOf(fox.prey);
    if (k >= 0) {
      rabbits.take(k);
      taken += 1;
    }
    fox.prey = -1;
    fox.hunger = 0;
    fox.missed = 0;
  }

  // Far from her it is as if it had gone straight home.
  function goneHome(fox: LiveFox): void {
    if (fox.prey >= 0 && rabbits.state[rabbits.indexOf(fox.prey)] === CAUGHT) eat(fox);
    if (hunting(fox)) rabbits.allClear();
    fox.prey = -1;
    fox.tries = fox.visits = fox.hurries = fox.shooed = false;
    if (scene?.fox === fox) scene = undefined;
    [fox.x, fox.y, fox.lastX, fox.lastY, fox.under, fox.lastUnder] = [fox.den.x, fox.den.y, fox.den.x, fox.den.y, 1, 1];
    for (const cub of fox.cubs) [cub.x, cub.y, cub.lastX, cub.lastY, cub.out, cub.lastOut] = [fox.den.x, fox.den.y, fox.den.x, fox.den.y, 0, 0];
    become(fox, DENNED);
  }

  function setPhase(phase: ScenePhase): void {
    if (scene !== undefined) [scene.phase, scene.since] = [phase, 0];
  }

  // Whether it is still in this forest.
  function move(fox: LiveFox): boolean {
    fox.since += TICK_SECONDS;
    if (fox.state !== DENNED || !scene) fox.hunger += TICK_SECONDS;
    fox.rests = Math.max(0, fox.rests - TICK_SECONDS);
    const prey = rabbits.indexOf(fox.prey);
    const mine = scene?.fox === fox;
    const door = before(fox.den, DOOR);
    fox.calls = Math.max(0, fox.calls - TICK_SECONDS);
    // So does coming near her, unless it tries; stalking still, it may go for another away from her.
    const nearHer = !fox.tries && fox.state >= STALKING && fox.state <= POUNCING && (byHer(fox.x, fox.y, SAFE_WITHIN) || (prey >= 0 && fox.state !== STALKING && byHer(rabbits.x[prey]!, rabbits.y[prey]!, SAFE_WITHIN)));
    // Rain, or a rabbit gone from where it could be caught, ends a hunt.
    if (fox.state >= STALKING && fox.state <= POUNCING && (prey < 0 || nearHer || meadow.weather === "rain")) {
      // Her being near costs it no long rest, and one it ran at in vain is one that got away.
      if (nearHer && fox.state >= DASHING) fox.missed += 1;
      callOff(fox);
      if (nearHer) fox.rests = RESTS_NEAR_HER;
    }
    switch (fox.state) {
      case DENNED: {
        fox.few = tooFew(fox) ? fox.few + 1 : 0;
        if (scene !== undefined) break;
        if (fox.few >= LEAVES_AFTER * TICK_HZ && daytime()) {
          fox.off = true;
          become(fox, COMING_OUT);
          break;
        }
        if (!daytime()) break;
        if (fox.hunger >= HUNGRY_AFTER && fox.rests <= 0 && !foxes.some(hunting) && (told || audience()) && !byHer(door.x, door.y, SAFE_WITHIN + MARGIN)) {
          const afar = preyFor(fox);
          const near = mayTry(fox) && (afar < 0 || fox.hunger < STARVING) ? preyFor(fox, true) : -1;
          const next = near >= 0 ? near : afar;
          if (next >= 0) {
            if (near >= 0) [fox.tries, untried] = [true, TRIES_EVERY];
            setOut(fox, next);
            break;
          }
          fox.rests = 1;
        }
        // Not hunting, it comes to see her now and then, one at a time.
        if (!told || regard.she === undefined || regard.stirs || fox.calls > 0 || foxes.some((other) => other.visits || other.tries)) break;
        const from = regard.off(door.x, door.y);
        fox.seat = from > VISITS_WITHIN || from < regard.step.leaves ? undefined : seatNear(fox);
        if (fox.seat === undefined) {
          fox.calls = 5;
          break;
        }
        [fox.visits, fox.sat] = [true, 0];
        become(fox, COMING_OUT);
        break;
      }
      case COMING_OUT: {
        const out = Math.min(1, fox.since / DOOR_SECONDS);
        fox.under = 1 - out;
        fox.heading = DEN_FACES;
        [fox.x, fox.y] = [fox.den.x + (door.x - fox.den.x) * out, fox.den.y + (door.y - fox.den.y) * out];
        if (out === 1) become(fox, fox.off ? LEAVING : fox.visits ? VISITING : STALKING);
        break;
      }
      case STALKING: {
        const [x, y] = [rabbits.x[prey]!, rabbits.y[prey]!];
        if (fox.tries && regard.off(fox.x, fox.y) <= SEEN_AT) {
          // She has seen it.
          fox.prey = -1;
          become(fox, SHOOED);
          break;
        }
        if (!rabbits.outside(prey) || (!fox.tries && byHer(x, y, SAFE_WITHIN))) {
          // It has gone in, or to her: another, or home.
          const next = preyFor(fox, fox.tries);
          if (next < 0) callOff(fox);
          else fox.prey = rabbits.id[next]!;
          break;
        }
        // It comes on till it is near the one it goes for, or another sees it.
        let nearest = Infinity;
        for (let k = 0; k < rabbits.count; k += 1) if (rabbits.outside(k)) nearest = Math.min(nearest, near(fox, rabbits.x[k]!, rabbits.y[k]!));
        if (!fox.tries && (near(fox, x, y) <= WATCHES || (nearest <= WATCHES - 1.2 && near(fox, x, y) <= WARY_WITHIN))) {
          // Some may have gone since it set out.
          if (tooFew(fox)) {
            callOff(fox);
            break;
          }
          if (!told) {
            // The first hunt's scene begins with the warning; if she cannot watch it now after all, it waits for another time.
            if (!audience()) {
              callOff(fox);
              break;
            }
            scene = { phase: "warning", since: 0, fox, rabbit: { x, y } };
          }
          rabbits.beware(fox.x, fox.y, WARY_WITHIN);
          become(fox, WATCHING);
          break;
        }
        if (fox.since > 40 || (fox.tries && regard.she === undefined) || walk(fox, x, y, STALK_SPEED) === "stuck") callOff(fox);
        break;
      }
      case WATCHING:
        fox.heading = Math.atan2(rabbits.y[prey]! - fox.y, rabbits.x[prey]! - fox.x);
        rabbits.beware(fox.x, fox.y, WARY_WITHIN);
        if (mine) scene!.rabbit = { x: rabbits.x[prey]!, y: rabbits.y[prey]! };
        if (fox.since + 1e-6 < WARN_SECONDS) break;
        // The scene is the one hunt that always catches.
        fox.frozen = mine || (rabbits.grown[prey]! >= 1 && random() < fox.missed * FREEZES) ? fox.prey : -1;
        rabbits.bolt(fox.x, fox.y, fox.frozen);
        become(fox, DASHING);
        if (mine) setPhase("hunt");
        break;
      case DASHING: {
        const [x, y] = [rabbits.x[prey]!, rabbits.y[prey]!];
        if (mine) scene!.rabbit = { x, y };
        // In cover it is safe: the fox stops, and looks about for it.
        if (rabbits.covered[prey] === 1 || rabbits.under[prey]! > 0 || fox.since > DASH_MOST) {
          become(fox, SEARCHING);
          break;
        }
        rabbits.bolt(fox.x, fox.y, fox.frozen);
        fox.heading = Math.atan2(y - fox.y, x - fox.x);
        if (fox.since < AFTER_THEM) break;
        if (near(fox, x, y) <= POUNCES) become(fox, POUNCING);
        else if (walk(fox, x, y, DASH_SPEED) === "stuck") become(fox, SEARCHING);
        break;
      }
      case POUNCING: {
        const [x, y] = [rabbits.x[prey]!, rabbits.y[prey]!];
        if (rabbits.covered[prey] === 1 || rabbits.under[prey]! > 0) {
          become(fox, SEARCHING);
          break;
        }
        // Through the air to where it will have its mouth on it.
        const left = Math.max(1, Math.round((LEAP_SECONDS - fox.since) * TICK_HZ) + 1);
        fox.heading = Math.atan2(y - fox.y, x - fox.x);
        const [tx, ty] = [x - Math.cos(fox.heading) * MOUTH_BEFORE, y - Math.sin(fox.heading) * MOUTH_BEFORE];
        fox.x += (tx - fox.x) / left;
        fox.y += (ty - fox.y) / left;
        if (fox.since + 1e-6 < LEAP_SECONDS) break;
        rabbits.caught(prey);
        rabbits.allClear();
        hold(fox, prey);
        become(fox, HOLDING);
        if (mine) setPhase("caught");
        break;
      }
      case HOLDING:
        hold(fox, prey);
        if (fox.since < (mine ? HOLDS + 0.8 : HOLDS)) break;
        become(fox, CARRYING);
        if (mine) setPhase("carry");
        break;
      case CARRYING: {
        const to = mine ? before(fox.den, DROP + 0.2) : door;
        const went = walk(fox, to.x, to.y, TROT_SPEED);
        hold(fox, prey);
        if (went === "going" && fox.since < 40) break;
        if (!mine) become(fox, GOING_IN);
        else {
          const at = before(fox.den, DROP);
          rabbits.carry(prey, at.x, at.y, LIES, 0);
          scene!.rabbit = at;
          become(fox, SITTING);
          setPhase("drop");
        }
        break;
      }
      case SEARCHING:
        if (fox.since < 0.15) break;
        fox.heading += Math.sin(fox.since * 2.6) * 0.09;
        if (fox.since < LOOKS_ABOUT) break;
        fox.missed += 1;
        callOff(fox);
        break;
      case TROTTING_HOME: {
        const went = walk(fox, door.x, door.y, fox.hurries ? HURRIES : TROT_SPEED);
        if (went !== "going") fox.hurries = fox.shooed = false;
        if (went === "stuck" && fox.since < 30) break;
        if (went !== "going") become(fox, GOING_IN);
        break;
      }
      case GOING_IN: {
        const into = Math.min(1, fox.since / DOOR_SECONDS);
        fox.under = into;
        fox.heading = DEN_FACES + Math.PI;
        [fox.x, fox.y] = [door.x + (fox.den.x - door.x) * into, door.y + (fox.den.y - door.y) * into];
        if (prey >= 0) hold(fox, prey);
        if (into < 1) break;
        if (prey >= 0) eat(fox);
        become(fox, DENNED);
        break;
      }
      case SITTING: {
        const at = before(fox.den, ...SITS);
        if (walk(fox, at.x, at.y, TROT_SPEED) === "going") break;
        // It watches the rabbit; its cubs; and, the rabbit given, looks back at her.
        const to = scene?.phase === "thanks" || scene?.phase === "give" ? before(fox.den, DROP, 1.1) : (scene?.rabbit ?? door);
        fox.heading = Math.atan2(to.y - fox.y, to.x - fox.x);
        break;
      }
      case SHOOED: {
        const at = safe ?? door;
        fox.heading = Math.atan2(at.y - fox.y, at.x - fox.x);
        if (fox.since < STOPS_FOR || (fox.since < SHOO_SECONDS && near(at, fox.x, fox.y) > STARTS_AT)) break;
        callOff(fox);
        // It is soon off again, away from her.
        [fox.hurries, fox.shooed, fox.rests] = [true, true, RESTS_NEAR_HER];
        break;
      }
      case VISITING: {
        const { she, step } = regard;
        const crowds = regard.stirs && regard.off(fox.x, fox.y) < step.leaves;
        if (she === undefined || fox.seat === undefined || crowds || !daytime() || fox.sat >= step.stays || fox.since > VISIT_MOST) {
          goFromHer(fox, crowds);
          break;
        }
        if (!regard.stirs && near(she, fox.seat.byX, fox.seat.byY) > COMES_ALONG) fox.seat = seatNear(fox);
        const went = fox.seat === undefined ? "stuck" : walk(fox, fox.seat.x, fox.seat.y, TROT_SPEED);
        if (went === "stuck") goFromHer(fox, false);
        if (went !== "there") break;
        fox.sat += TICK_SECONDS;
        fox.heading = Math.atan2(she.y - fox.y, she.x - fox.x);
        break;
      }
      case LEAVING: {
        const out = edge.nearest(fox.x, fox.y);
        fox.trail.unshift({ x: fox.x, y: fox.y, heading: fox.heading });
        fox.trail.length = Math.min(fox.trail.length, 40);
        // The den stands out of sight of where she was, so it may be past the edge of what she sees already.
        const beyond = edge.beyond(fox.x, fox.y, 4);
        const away = beyond ? undefined : near(out, meadow.focus.x, meadow.focus.y);
        const [dx, dy] = away === undefined ? [0, 0] : [((out.x - meadow.focus.x) / away) * 5, ((out.y - meadow.focus.y) / away) * 5];
        if (beyond || fox.since > 40) return false;
        const to = ways.nearestOpen(out.x + dx, out.y + dy);
        if (to === undefined || walk(fox, to.x, to.y, TROT_SPEED) !== "going") return false;
        break;
      }
    }
    return true;
  }

  function moveCubs(fox: LiveFox): void {
    const mine = scene?.fox === fox ? scene : undefined;
    const peeking = told && scene === undefined && daytime() && !hunting(fox) && (meadow.ticks / TICK_HZ + fox.id * 17) % PEEK_EVERY < PEEK_FOR;
    const called = mine !== undefined && (mine.phase === "cubs" || mine.phase === "ask" || mine.phase === "give");
    fox.cubs.forEach((cub, k) => {
      if (fox.state === LEAVING) {
        // One behind another after their mother.
        const at = fox.trail[(k + 1) * 4];
        if (at !== undefined) [cub.x, cub.y, cub.heading, cub.out] = [at.x, at.y, at.heading, 1];
        return;
      }
      if (mine?.phase === "take") {
        // Two carry it in, the last behind.
        const through = Math.min(1, mine.since / LASTS.take);
        const spot = before(fox.den, (GIVEN + (k === 1 ? 0.45 : 0)) * (1 - ease(through)), k === 1 ? 0 : (1 - k) * 0.42);
        const from = before(fox.den, CUB_SPOTS[k]![0], CUB_SPOTS[k]![1]);
        const joined = Math.min(1, mine.since / 0.4);
        [cub.x, cub.y] = [from.x + (spot.x - from.x) * joined, from.y + (spot.y - from.y) * joined];
        cub.heading = DEN_FACES + Math.PI;
        cub.out = 1 - Math.max(0, through - 0.6) / 0.4;
        return;
      }
      const wanted = called || peeking ? 1 : 0;
      // One after another, the boldest first.
      if (wanted === 1 && called && mine.phase === "cubs" && mine.since < k * 0.45) return;
      cub.out = Math.max(0, Math.min(1, cub.out + (wanted === 1 ? 1 : -1) * TICK_SECONDS));
      const [out, side] = CUB_SPOTS[k]!;
      const at = before(fox.den, out * cub.out, side * cub.out);
      [cub.x, cub.y] = [at.x, at.y];
      cub.heading = wanted === 0 ? DEN_FACES + Math.PI : mine === undefined ? DEN_FACES + 0.7 * Math.sin(meadow.ticks / 13 + k * 2) : Math.atan2(mine.rabbit.y - cub.y, mine.rabbit.x - cub.x);
    });
  }

  // The scene, past the hunt: each phase after the last, whatever else is so.
  function tell(): void {
    if (scene === undefined) return;
    scene.since += TICK_SECONDS;
    const { phase, fox } = scene;
    if (!(phase in LASTS)) return;
    const lasts = LASTS[phase as keyof typeof LASTS];
    const over = scene.since + 1e-6 >= lasts;
    const prey = rabbits.indexOf(fox.prey);
    const carry = (at: { x: number; y: number }, up: number): void => {
      scene!.rabbit = at;
      if (prey >= 0) rabbits.carry(prey, at.x, at.y, LIES + (HELD - LIES) * Math.min(1, up / LEVEL), up);
    };
    if (phase === "give") {
      // She lifts it, brings it to the cubs and lays it down.
      const through = scene.since / lasts;
      const along = ease(Math.min(1, Math.max(0, (through - 0.25) / 0.45)));
      carry(before(fox.den, DROP + (GIVEN - DROP) * along), 0.3 * ease(Math.min(1, through / 0.25)) * (1 - ease(Math.min(1, Math.max(0, (through - 0.75) / 0.25)))));
    } else if (phase === "take") {
      const through = Math.min(1, scene.since / lasts);
      carry(before(fox.den, GIVEN * (1 - ease(through))), 0.12 * Math.min(1, scene.since / 0.4));
      if (over) {
        told = true;
        eat(fox);
      }
    } else if ((phase === "drop" || phase === "cubs" || phase === "ask") && prey >= 0) carry(scene.rabbit, 0);
    if (!over) return;
    if (phase === "drop") setPhase("cubs");
    else if (phase === "cubs") setPhase("ask");
    else if (phase === "ask") setPhase("give");
    else if (phase === "give") setPhase("take");
    else if (phase === "take") setPhase("thanks");
    else if (phase === "thanks") {
      setPhase("others");
      become(fox, TROTTING_HOME);
    } else scene = undefined;
  }

  // Looks at where she is, once a tick, and has the rabbits near her gather round her while a fox is about.
  function mindHer(): void {
    regard.tick(() => foxes.some((fox) => (fox.under === 0 && regard.off(fox.x, fox.y) <= FOND_WITHIN) || fox.cubs.some((cub) => cub.out === 1 && regard.off(cub.x, cub.y) <= FOND_WITHIN)));
    if (regard.she !== undefined) safe = { x: regard.she.x, y: regard.she.y };
    untried = Math.max(0, untried - TICK_SECONDS);
    if (regard.she === undefined || !told || scene !== undefined) return;
    const prowler = foxes.find((fox) => fox.under === 0 && regard.off(fox.x, fox.y) <= ABOUT_WITHIN && ((fox.state >= STALKING && fox.state <= POUNCING) || fox.state === SHOOED || (fox.state === VISITING && regard.step.guarded)));
    if (prowler !== undefined) rabbits.gather(regard.she, prowler);
  }

  function reset(fresh: number): void {
    random = mulberry32(fresh ^ 0x5bd1e995);
    [foxes, dens, many, taken, scene, told] = [[], [], 0, 0, undefined, !story];
    [safe, untried] = [undefined, 0];
    regard.startOver();
  }

  return {
    get foxes() {
      return foxes;
    },
    get dens() {
      return dens;
    },
    get scene() {
      if (scene === undefined) return undefined;
      return { ...scene, lasts: scene.phase in LASTS ? LASTS[scene.phase as keyof typeof LASTS] : undefined };
    },
    get taken() {
      return taken;
    },
    get shooing() {
      return foxes.find((fox) => fox.state === SHOOED || (fox.state === TROTTING_HOME && fox.shooed && fox.since < SHOOS_ON));
    },
    get fondness() {
      return regard.seconds;
    },
    growFond: (seconds) => regard.startOver(seconds),
    tick() {
      edge.centreOn(meadow.focus.x, meadow.focus.y);
      mindHer();
      come();
      tell();
      foxes = foxes.filter((fox) => {
        [fox.lastX, fox.lastY, fox.lastUnder] = [fox.x, fox.y, fox.under];
        for (const cub of fox.cubs) [cub.lastX, cub.lastY, cub.lastOut] = [cub.x, cub.y, cub.out];
        if (!lives(fox.x, fox.y) || !lives(fox.den.x, fox.den.y)) {
          if (fox.state === LEAVING) return false;
          if (fox.state !== DENNED) goneHome(fox);
          return true;
        }
        if (!move(fox)) return false;
        moveCubs(fox);
        return true;
      });
    },
    give() {
      if (scene?.phase !== "ask") return false;
      setPhase("give");
      return true;
    },
    reset,
    crowdIn(x, y) {
      const den = { x, y };
      dens.push(den);
      const fox = family(den);
      const at = before(den, DOOR);
      [fox.x, fox.y, fox.lastX, fox.lastY, fox.under, fox.lastUnder, fox.state, fox.hunger] = [at.x, at.y, at.x, at.y, 0, 0, SITTING, 0];
      fox.cubs.forEach((cub, k) => {
        const [out, side] = CUB_SPOTS[k]!;
        const spot = before(den, out, side);
        [cub.x, cub.y, cub.lastX, cub.lastY, cub.out, cub.lastOut] = [spot.x, spot.y, spot.x, spot.y, 1, 1];
      });
    },
  };
}

function ease(t: number): number {
  return t * t * (3 - 2 * t);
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
