import type { Aim } from "@little-forest/hands/aim";
import type { GameEvent } from "@little-forest/hands/events";
import type { Spirit } from "@little-forest/hands/spirit";
import { SLEEP_SECONDS, type SpiritMoment } from "@little-forest/look-and-sound/forest-spirit";
import { BED_AT, DOOR_AT, HALF_WIDE, PILLOW_WAY, touchesHome } from "@little-forest/look-and-sound/home";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, type TimeOfDay } from "@little-forest/meadow/day";
import type { Footprint, Meadow } from "@little-forest/meadow/meadow";

// Her home, which she grows herself (contract_48a67b77a921, 2.4; ADR-0051 D12; Mick, voice.note_c7a30c528b15: "she grows the bed
// and she eventually grows like a, a proper roof over the top of it and you know it turns to a proper house"). It comes up out of the
// ground by her dancing, on one spot near where she starts: a bed on the first day, a roof over it the next, and the day after a house.
// At the end of every dusk she goes home by herself and sleeps the short night there, and at dawn gets up and stretches, to flowers
// opened round it. By day a tap on it brings her over, and she goes in for a moment and comes out again. Each of these is an event
// (hands' events.ts): she only watches, and no tap does anything in it.
//
// It is no plant and no land of the meadow's, so neither flood nor drought touches it: once grown it is there till a start-over.
// The night is the meadow's own (day.ts), so she waits for the dawn there; but its own clock ends every event whatever comes.
export const BED = 1;
export const ROOF = 2;
export const HOUSE = 3;

// She grows the next of it this long into the day, in seconds, one a day; if she is far off then, or the day is too busy, before she
// sleeps that night. A number to tune.
export const GROWS_AT = 100;
export const RAISES = 6.5;
// She sets off home this long before night falls, in seconds, to be in as it darkens; and this much sooner with some of it to grow first.
export const HEADS_HOME = 11;
const GROWS_FIRST = RAISES + 3;
// Later in the night than this there is no time left to go in and sleep, if another event held her till then.
const TOO_LATE = NIGHT_SECONDS - 5;
// Further from home than this, in cells, the screen dims for a moment as she sets off toward it at night, and shows her almost there.
export const FAR = 11;
const SETS_OFF = 1.2;
const DIMS = 0.45;
const PACE = 2.2;
// She is where she is going by this long after she sets off, whatever comes.
const THERE_BY = 5.4;
const TOUCHES = 0.9;
const ENTERS = 1.4;
const LEAVES = 1.3;
const CLIMBS = 2.4;
const RESTS = 2.6;
const WAKES = 1;
const STRETCHES = 2.6;
// The leaf that bends over her, once, on a rainy night before her roof (contract_e8ce1410f3a1, 2.8; ADR-0051 D13): how long after she lies down it
// begins, how long it takes, how long at least it is over her before she gets up, and how long it takes to go as she does.
const LEAF_WAITS = 1.6;
const LEAF_COMES = 8;
const LEAF_STAYS = 4;
const LEAF_GOES = 4.4;
export const HOME_MOST = 55;

// Where she stands, down the screen and across it from the middle of it, in cells: to dance it up, before her bed, and before her door.
const DANCES = [0.9, -(HALF_WIDE + 0.65)] as const;
const BEDSIDE = [1.05, 0.25] as const;
const DOORSTEP = [1.45, DOOR_AT.across] as const;
// She goes round it, this far to the side, coming from behind.
const PASSES = HALF_WIDE + 0.45;
// Its spot: this far from the middle of the map, where a forest opens, in cells, clear for this far round and for its dooryard before it.
const [NEAREST, FURTHEST] = [3, 6.5];
const PLOT = 1.35;
const [YARD, YARD_WIDE] = [1.9, 0.95];
// Something as tall as a tree this near before it would hide it. Each cell higher is worth going so much further for.
const HIDES = 3.4;
const HIGHER = 3;

export interface Place {
  readonly x: number;
  readonly y: number;
}
const DOWN = Math.SQRT1_2;
// So far down the screen from a place, and across it to the right.
const from = ({ x, y }: Place, down: number, across = 0): Place => ({ x: x + (down + across) * DOWN, y: y + (down - across) * DOWN });
// Where she stands to go into it.
const stepOf = (home: Place, house: boolean): Place => (house ? from(home, ...DOORSTEP) : from(home, ...BEDSIDE));
const apart = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.y - b.y);
const smooth = (t: number): number => {
  const at = Math.min(1, Math.max(0, t));
  return at * at * (3 - 2 * at);
};

export interface HomeEvent extends GameEvent {
  readonly moment: SpiritMoment | undefined;
  readonly through: number;
}

export interface HerHome {
  // Its spot, once settled; and how it looks now: how far it has grown (0 none, BED, ROOF, HOUSE, and between them as it comes up), how far
  // its door stands open, how far she is up at the window inside, how far the blanket is over her, how dim the screen is as it cuts to her nearly there,
  // and how far the leaf has come up and bent over her.
  readonly at: Place | undefined;
  readonly grown: number;
  readonly open: number;
  readonly inside: number;
  readonly covered: number;
  readonly dim: number;
  readonly leaf: number;
  // The ground kept clear for it and before it, from when its spot is settled (Meadow's standStill): animals go round what stands there.
  readonly clear: readonly Footprint[];
  // Settles its spot, if it has none, clear of all that stands on the land.
  settle(): void;
  // Whether a tap at (x, y) on the ground is on it, as it is seen.
  touched(x: number, y: number): boolean;
  // She is to go in, once she is there: where to send her. Till then another tap or an event has her forget it.
  tapped(): Aim;
  forget(): void;
  // What it is time for, if anything: begin it.
  due(): HomeEvent | undefined;
  startOver(): void;
}

// called: whether a tap has her. cut: the camera is to be at (x, y) at once.
export function createHome(meadow: Meadow, spirit: Spirit, called: () => boolean, cut: (x: number, y: number) => void = () => {}): HerHome {
  let at: Place | undefined;
  let [grown, open, inside, covered, dim, leaf] = [0, 0, 0, 0, 0, 0];
  let clear: readonly Footprint[] = [];
  // The last day she grew any of it, and the last night she went home, counted from the first.
  let [grew, slept] = [-1, -1];
  let visits = false;
  // Whether this forest has had its leaf.
  let sheltered = false;

  function settle(): void {
    if (at !== undefined) return;
    const middle = { x: meadow.size / 2, y: meadow.size / 2 };
    let best = -Infinity;
    for (let away = NEAREST; away <= FURTHEST; away += 0.5) {
      for (let k = 0; k < 24; k += 1) {
        const turn = (k / 24) * Math.PI * 2;
        const spot = { x: middle.x + Math.cos(turn) * away, y: middle.y + Math.sin(turn) * away };
        const yard = from(spot, YARD);
        if (!meadow.fits(spot.x, spot.y, PLOT) || !meadow.fits(yard.x, yard.y, YARD_WIDE) || meadow.river?.bed(spot.x, spot.y, PLOT + 1) === true) continue;
        if (meadow.still.some((thing) => hides(thing, spot))) continue;
        const score = HIGHER * (meadow.heightAt(spot.x, spot.y) - meadow.slopeAt(spot.y)) - away;
        if (score > best) [best, at] = [score, spot];
      }
    }
    // With no such spot, the nearest there is room at.
    at ??= meadow.room(middle.x + NEAREST, middle.y - NEAREST, PLOT, false) ?? from(middle, 0, NEAREST);
    keepClear();
  }

  function keepClear(): void {
    if (at === undefined) return;
    const stands = grown > 0;
    clear = [
      // As through a stone, no grass shows through it.
      { ...at, radius: grown > BED ? HALF_WIDE : stands ? 0.8 : PLOT, solid: stands, ...(stands ? { stone: true } : {}) },
      ...(stands ? [{ ...at, radius: PLOT }] : []),
      { ...from(at, YARD), radius: YARD_WIDE },
    ];
  }

  type Part = "goes" | "raises" | "touches" | "enters" | "sleeps" | "leaves" | "climbs" | "abed" | "rises" | "stretches";
  function begin(home: Place, why: "grows" | "night" | "visits", grows: boolean): HomeEvent {
    const stage = Math.floor(grown) + (grows ? 1 : 0);
    const house = stage >= HOUSE;
    const step = stepOf(home, house);
    const into = house ? from(home, DOOR_AT.down, DOOR_AT.across) : from(home, BED_AT, PILLOW_WAY);
    const parts: { part: Part; to?: Place }[] = [];
    if (grows) parts.push({ part: "goes", to: from(home, ...DANCES) }, { part: "raises" });
    if (why !== "grows") parts.push({ part: "goes", to: step }, ...(house ? (["touches", "enters", "sleeps", "leaves"] as const) : (["climbs", "abed", "rises"] as const)).map((part) => ({ part })));
    if (why === "night") parts.push({ part: "stretches" });

    let near = why !== "night" || apart(spirit, home) <= FAR;
    let [clock, since] = [0, 0];
    let moment: SpiritMoment | undefined;
    let through = 0;
    let opened = false;
    // How long ago the leaf began to come over her tonight, if it has.
    let leafing: number | undefined;
    // Behind it she goes round, never through it.
    const wayTo = (to: Place): Place => {
      const [dx, dy] = [spirit.x - home.x, spirit.y - home.y];
      const [across, down] = [(dx - dy) * DOWN, (dx + dy) * DOWN];
      return down < 0.5 && Math.abs(across) < PASSES - 0.05 ? from(home, Math.min(0.55, down + 1), across < 0 ? -PASSES : PASSES) : to;
    };
    const flowers = (): void => {
      if (!opened) meadow.openBy(step.x, step.y);
      opened = true;
    };
    const between = (share: number): void => spirit.stand(step.x + (into.x - step.x) * share, step.y + (into.y - step.y) * share);
    // The weather is only looked at, never made to rain for it. Once begun it stays, whatever the weather does.
    const shelter = (seconds: number): void => {
      const { phase } = meadow.time;
      if (!sheltered && why === "night" && stage < ROOF && since >= LEAF_WAITS && meadow.weather === "rain" && (phase === "dusk" || phase === "night")) [sheltered, leafing] = [true, 0];
      if (leafing === undefined) return;
      leafing += seconds;
      leaf = Math.min(1, leafing / LEAF_COMES);
    };
    // Whether she has slept, or rested, long enough.
    const rested = (): boolean => {
      if (why === "visits") return since >= RESTS;
      const { phase, seconds: hour } = meadow.time;
      if (phase !== "dusk") flowers();
      const morning = phase === "day" || (phase === "dawn" && hour >= DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS + WAKES);
      const seen = leafing === undefined || leafing >= LEAF_COMES + LEAF_STAYS;
      if (since < 1 || (!(morning && seen) && clock < HOME_MOST - 10)) return false;
      flowers();
      return true;
    };

    // Moves the part she is in on; whether it is done.
    function goOn(part: Part, to: Place | undefined, seconds: number): boolean {
      const lasts = (length: number): boolean => (through = Math.min(1, since / length)) >= 1;
      if (part !== "goes") moment = part;
      switch (part) {
        case "goes": {
          if (!near) {
            spirit.chase(to!.x, to!.y, PACE);
            dim = Math.min(1, Math.max(0, (since - SETS_OFF) / DIMS));
            if (dim < 1) return false;
            near = true;
            const almost = from(home, 2.6, to === step ? 3 : -4.2);
            spirit.stand(almost.x, almost.y);
            cut(from(home, 0.1).x, from(home, 0.1).y);
          } else dim = Math.max(0, dim - seconds / DIMS);
          const way = wayTo(to!);
          const left = apart(way, spirit) + (way === to ? 0 : 2.5);
          spirit.chase(way.x, way.y, Math.max(PACE, left / Math.max(0.3, THERE_BY - 1 - since)));
          if (apart(to!, spirit) > 1e-3 && since < THERE_BY) return false;
          spirit.stand(to!.x, to!.y);
          dim = 0;
          return true;
        }
        case "raises": {
          const done = lasts(RAISES);
          grown = Math.max(grown, stage - 1 + 0.999 * Math.min(1, Math.max(0, (through - 0.12) / 0.76)));
          if (done) {
            grown = stage;
            keepClear();
          }
          return done;
        }
        case "touches": {
          const done = lasts(TOUCHES);
          open = smooth((through - 0.4) / 0.6);
          return done;
        }
        case "enters":
        case "leaves": {
          const done = lasts(part === "enters" ? ENTERS : LEAVES);
          const t = part === "enters" ? through : 1 - through;
          between(Math.min(1, t / 0.85));
          // It closes behind her, and opens before her.
          open = Math.min(1, Math.max(0, (1 - t) / 0.15));
          if (part === "leaves") {
            open = Math.min(1, through / 0.15);
            inside = Math.max(0, 1 - through / 0.15);
            if (done) spirit.stand(step.x, step.y);
          } else if (done) open = 0;
          return done;
        }
        case "sleeps":
          inside = Math.min(1, inside + seconds / 0.8);
          through = since / SLEEP_SECONDS;
          return rested();
        case "climbs":
        case "rises": {
          const done = lasts(CLIMBS);
          between(smooth((part === "climbs" ? through : 1 - through) / 0.55));
          if (part === "rises") covered = 1 - smooth(through / 0.3);
          return done;
        }
        case "abed":
          covered = smooth(since / 1.4);
          through = since / SLEEP_SECONDS;
          shelter(seconds);
          return rested();
        case "stretches":
          open = Math.max(0, open - seconds / 0.6);
          return lasts(STRETCHES);
      }
    }

    return {
      get moment() {
        return moment;
      },
      get through() {
        return through;
      },
      // At it and her before it; but where she is, till it cuts.
      look: () => (near ? from(home, 0.1) : spirit),
      step(seconds) {
        clock += seconds;
        since += seconds;
        moment = undefined;
        const { part, to } = parts[0]!;
        if (part !== "abed") leaf = Math.max(0, leaf - seconds / LEAF_GOES);
        if (!goOn(part, to, seconds)) return true;
        parts.shift();
        since = through = 0;
        // How she holds herself goes with it at once, or she would be seen for a frame as she began the last.
        const next = parts[0]?.part;
        moment = next === "goes" ? undefined : next;
        if (next !== undefined) return true;
        open = 0;
        return false;
      },
    };
  }

  const today = (): number => Math.floor(meadow.ticks / (CYCLE_SECONDS * TICK_HZ));
  return {
    get at() {
      return at;
    },
    get grown() {
      return grown;
    },
    get open() {
      return open;
    },
    get inside() {
      return inside;
    },
    get covered() {
      return covered;
    },
    get dim() {
      return dim;
    },
    get leaf() {
      return leaf;
    },
    get clear() {
      return clear;
    },
    settle,
    touched: (x, y) => at !== undefined && touchesHome({ ...at, grown }, x, y),
    tapped() {
      visits = true;
      const home = at ?? spirit;
      const step = stepOf(home, grown >= HOUSE);
      // From behind it she comes to its side first, and the event has her round it.
      const [dx, dy] = [spirit.x - home.x, spirit.y - home.y];
      const [across, down] = [(dx - dy) * DOWN, (dx + dy) * DOWN];
      const { x, y } = down < 0.5 && Math.abs(across) < PASSES + 1 ? from(home, 0.3, across < 0 ? -PASSES : PASSES) : step;
      return { x, y, flower: -1 };
    },
    forget() {
      visits = false;
    },
    due() {
      settle();
      const day = today();
      const grows = grown < Math.min(HOUSE, day + 1) && grew !== day;
      const start = (why: "grows" | "night" | "visits", more: boolean): HomeEvent => {
        visits = false;
        if (more) grew = day;
        if (why === "night") slept = day;
        return begin(at!, why, more);
      };
      if (slept !== day && headsHome(meadow.time, grows ? GROWS_FIRST : 0)) return start("night", grows);
      if (called() || spirit.travelling) return undefined;
      if (visits) {
        if (grown >= BED && apart(spirit, at!) < 3.5) return start("visits", false);
        visits = false;
      }
      const { phase, seconds } = meadow.time;
      if (grows && phase === "day" && seconds >= GROWS_AT && spirit.dance === undefined && apart(spirit, at!) <= FAR) return start("grows", true);
      return undefined;
    },
    startOver() {
      at = undefined;
      clear = [];
      [grown, open, inside, covered, dim, leaf, grew, slept, visits, sheltered] = [0, 0, 0, 0, 0, 0, -1, -1, false, false];
    },
  };
}

// Whether something standing there would hide a home at this spot, or crowd it.
function hides({ x, y, radius, shelter }: Footprint, spot: Place): boolean {
  const [dx, dy] = [x - spot.x, y - spot.y];
  const [across, down] = [(dx - dy) * DOWN, (dx + dy) * DOWN];
  return shelter === true && down > 0 && down < HIDES && Math.abs(across) < HALF_WIDE + radius + 0.4;
}

// Whether it is time for her to go home, given this much sooner than HEADS_HOME.
export function headsHome({ seconds }: TimeOfDay, sooner = 0): boolean {
  const falls = DAY_SECONDS + DUSK_SECONDS;
  return seconds >= falls - HEADS_HOME - sooner && seconds < falls + TOO_LATE;
}
