import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import type { Meadow } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";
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
export type FoxState = typeof DENNED | typeof STALKING | typeof WATCHING | typeof DASHING | typeof POUNCING | typeof HOLDING | typeof CARRYING | typeof SEARCHING | typeof TROTTING_HOME | typeof GOING_IN | typeof COMING_OUT | typeof LEAVING | typeof SITTING;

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
}

export interface Foxes {
  readonly foxes: readonly Fox[];
  // Every den made in this forest, lived in or not, by its mound's middle.
  readonly dens: ReadonlyArray<{ readonly x: number; readonly y: number }>;
  // The first hunt's scene while it plays.
  readonly scene: FoxScene | undefined;
  // How many rabbits foxes have taken in this forest.
  readonly taken: number;
  tick(): void;
  // Her tap: gives the rabbit to the cubs. Whether the scene was asking for it.
  give(): boolean;
  reset(seed: number): void;
  // For the performance harness only, never her play: a family out before its den at (x, y).
  crowdIn(x: number, y: number): void;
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

export function createFoxes(meadow: Meadow, rabbits: Rabbits, { seed = 1, story = true, audience = () => true }: FoxesOptions = {}): Foxes {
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
  rabbits.denned((x, y, radius) => dens.some((den) => Math.hypot(den.x - x, den.y - y) < DEN_ROOM + radius || near(before(den, 2.2), x, y) < DEN_YARD + radius));

  const near = (at: { x: number; y: number }, x: number, y: number): number => Math.hypot(at.x - x, at.y - y);
  const lives = (x: number, y: number): boolean => x >= meadow.live.minX + 1 && y >= meadow.live.minY + 1 && x <= meadow.live.maxX - 1 && y <= meadow.live.maxY - 1;
  const daytime = (): boolean => meadow.time.phase === "day" && meadow.weather === "clear";
  const hunting = (fox: LiveFox): boolean => fox.state >= STALKING && fox.state <= CARRYING;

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
    const fox: LiveFox = { ...inside(), id: nextId, den, state: DENNED, since: 0, hunger: HUNGRY_AFTER - SETTLES, rests: 0, few: 0, prey: -1, missed: 0, frozen: -1, under: 1, lastUnder: 1, off: false, cubs: Array.from({ length: CUBS }, () => ({ ...inside(), out: 0, lastOut: 0 })), way: undefined, trail: [] };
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
  // scene it must be grown, and where she can see it.
  function preyFor(fox: LiveFox): number {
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
      const cost = away + (rabbits.exposed(k) ? 0 : 1000);
      if (cost < bestAway) [best, bestAway] = [k, cost];
    }
    return best;
  }

  // It sets off home with nothing, and they are safe again.
  function callOff(fox: LiveFox): void {
    rabbits.allClear();
    fox.prey = -1;
    fox.rests = RESTS;
    if (scene !== undefined && scene.fox === fox) scene = undefined;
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
    // Rain, or a rabbit gone from where it could be caught, ends a hunt.
    if (fox.state >= STALKING && fox.state <= POUNCING && (prey < 0 || meadow.weather === "rain")) callOff(fox);
    switch (fox.state) {
      case DENNED: {
        fox.few = tooFew(fox) ? fox.few + 1 : 0;
        if (scene !== undefined) break;
        if (fox.few >= LEAVES_AFTER * TICK_HZ && daytime()) {
          fox.off = true;
          become(fox, COMING_OUT);
          break;
        }
        if (fox.hunger < HUNGRY_AFTER || fox.rests > 0 || !daytime() || foxes.some(hunting) || (!told && !audience())) break;
        const next = preyFor(fox);
        if (next < 0) {
          fox.rests = 1;
          break;
        }
        fox.prey = rabbits.id[next]!;
        become(fox, COMING_OUT);
        break;
      }
      case COMING_OUT: {
        const out = Math.min(1, fox.since / DOOR_SECONDS);
        fox.under = 1 - out;
        fox.heading = DEN_FACES;
        [fox.x, fox.y] = [fox.den.x + (door.x - fox.den.x) * out, fox.den.y + (door.y - fox.den.y) * out];
        if (out === 1) become(fox, fox.off ? LEAVING : STALKING);
        break;
      }
      case STALKING: {
        const [x, y] = [rabbits.x[prey]!, rabbits.y[prey]!];
        if (!rabbits.outside(prey)) {
          // It has gone in: another, or home.
          const next = preyFor(fox);
          if (next < 0) callOff(fox);
          else fox.prey = rabbits.id[next]!;
          break;
        }
        // It comes on till it is near the one it goes for, or another sees it.
        let nearest = Infinity;
        for (let k = 0; k < rabbits.count; k += 1) if (rabbits.outside(k)) nearest = Math.min(nearest, near(fox, rabbits.x[k]!, rabbits.y[k]!));
        if (near(fox, x, y) <= WATCHES || (nearest <= WATCHES - 1.2 && near(fox, x, y) <= WARY_WITHIN)) {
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
        if (fox.since > 40 || walk(fox, x, y, STALK_SPEED) === "stuck") callOff(fox);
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
        const went = walk(fox, door.x, door.y, TROT_SPEED);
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

  function reset(fresh: number): void {
    random = mulberry32(fresh ^ 0x5bd1e995);
    [foxes, dens, many, taken, scene, told] = [[], [], 0, 0, undefined, !story];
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
    tick() {
      edge.centreOn(meadow.focus.x, meadow.focus.y);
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
