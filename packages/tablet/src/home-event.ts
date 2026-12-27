import type { GameEvent } from "@little-forest/hands/events";
import type { Spirit } from "@little-forest/hands/spirit";
import type { SpiritMoment } from "@little-forest/look-and-sound/forest-spirit";
import { CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, type TimeOfDay } from "@little-forest/meadow/day";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { type Meadow, TREE } from "@little-forest/meadow/meadow";

// Her home tree (ADR-0048 D3 to D6; Mick, voice.note_3a2a66eb6b7e: "maybe she finds a tree magics it into her home goes in to sleep
// then we get day again?"; voice.note_1842f5a63b33: "let's make it what ever tree is closest at the time and that becomes her
// permanent home"), an event (hands' events.ts) at the end of every dusk. On the first night the closest standing tree to her is chosen, and it
// is her home for as long as the forest lasts, however near another stands on a later night. She walks to it and lays her hands on it,
// and a little door and a window come; she goes in, and is safe inside through the short night, its window warm; and at dawn she comes
// out and stretches, to flowers opened by her door. She only watches: no tap does anything in it.
//
// The night is the meadow's own (day.ts), so it waits for the dawn there; but its own clock ends it whatever comes.

// It begins this long before night falls, in seconds: enough to walk, touch the tree and go in, and the window lit as it darkens.
export const HEADS_HOME = 11;
// Later in the night than this there is no time left to go in and sleep, if another event held her till then.
const TOO_LATE = NIGHT_SECONDS - 5;
// Further from home than this, in cells, she sets off toward it, and the screen dims for a moment and shows her almost there.
export const FAR = 11;
const SETS_OFF = 1.2;
const DIMS = 0.45;
const THERE_BY = 5.4;
const PACE = 2.8;
const TOUCHES = 1.9;
const TOUCHES_AFTER = 0.9;
const ENTERS = 1.4;
const WAKES = 1;
const LEAVES = 1.3;
const STRETCHES = 2.6;
export const HOME_MOST = 45;
// How far before the tree she stands, down the screen, in cells, and how near its middle her door is; and how far to the side she
// passes it, coming from behind.
export const DOORSTEP = 0.85;
const DOORWAY = 0.12;
const PASSES = 1;
// Nothing grows within this of her doorstep.
const DOORYARD = 0.55;

export interface Tree {
  readonly x: number;
  readonly y: number;
}
const DOWN = Math.SQRT1_2;
// So far down the screen, and across it to the right, from a tree.
const before = ({ x, y }: Tree, down: number, across = 0): Tree => ({ x: x + (down + across) * DOWN, y: y + (down - across) * DOWN });

// Of these trees the closest to her that she can walk to; undefined only with none.
export function closestTree(from: Tree, trees: readonly Tree[], { min, max }: Meadow["reach"]): Tree | undefined {
  let [closest, least]: [Tree | undefined, number] = [undefined, Infinity];
  for (const tree of trees) {
    const step = before(tree, DOORSTEP);
    const away = Math.hypot(tree.x - from.x, tree.y - from.y);
    if (away < least && step.x >= min && step.y >= min && step.x <= max && step.y <= max) [closest, least] = [tree, away];
  }
  return closest === undefined ? undefined : { x: closest.x, y: closest.y };
}

// The living trees on the land round her.
export function livingTrees(meadow: Meadow): Tree[] {
  const { minX, minY, maxX, maxY } = meadow.live;
  const found: Tree[] = [];
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
    const [x, y] = [meadow.flowerX[plant]!, meadow.flowerY[plant]!];
    if (meadow.flowerKind[plant] === TREE && x >= minX && y >= minY && x < maxX && y < maxY) found.push({ x, y });
  }
  return found;
}

export interface HomeEvent extends GameEvent {
  readonly moment: SpiritMoment | undefined;
  readonly through: number;
}

export interface HomeTree {
  // Where it stands, from the first night on; and how it looks now: how far the door and window have come, how far the door stands open,
  // how far she is up at the window inside, and how dim the screen is as it cuts to her nearly home, each 0 to 1.
  readonly tree: Tree | undefined;
  readonly grown: number;
  readonly open: number;
  readonly inside: number;
  readonly dim: number;
  // The ground before its door, kept clear.
  readonly dooryard: { x: number; y: number; radius: number } | undefined;
  // Her going home, if it is time and she has not been tonight: begin it.
  due(): HomeEvent | undefined;
  // Forgets it: a forest started over.
  startOver(): void;
}

// trees: every tree standing round her, asked on the first night alone. cut: the camera is to be at (x, y) at once.
export function createHomeTree(meadow: Meadow, spirit: Spirit, trees: () => readonly Tree[], cut: (x: number, y: number) => void = () => {}): HomeTree {
  let tree: Tree | undefined;
  let [grown, open, inside, dim] = [0, 0, 0, 0];
  // The last night she went home, counted from the first.
  let slept = -1;

  function goHome(home: Tree, first: boolean): HomeEvent {
    const step = before(home, DOORSTEP);
    const door = before(home, DOORWAY);
    const far = Math.hypot(spirit.x - step.x, spirit.y - step.y) > FAR;
    let part: "goes" | "touches" | "enters" | "sleeps" | "leaves" | "stretches" = "goes";
    let [clock, since] = [0, 0];
    let moment: SpiritMoment | undefined;
    let through = 0;
    let opened = false;
    let near = !far;
    const touching = first ? TOUCHES : TOUCHES_AFTER;
    const lasts = (seconds: number): boolean => (through = Math.min(1, since / seconds)) >= 1;
    const next = (to: typeof part): void => {
      // How she holds herself goes with it at once, or she would be seen for a frame as she began the last.
      [part, since, through, moment] = [to, 0, 0, to === "goes" ? undefined : to];
    };
    // Behind the tree she goes round it, never through it.
    const wayTo = (): Tree => {
      const [dx, dy] = [spirit.x - home.x, spirit.y - home.y];
      const [across, down] = [(dx - dy) * DOWN, (dx + dy) * DOWN];
      return down < 0.1 && Math.abs(across) < PASSES - 0.05 ? before(home, 0.1, across < 0 ? -PASSES : PASSES) : step;
    };
    const flowers = (): void => {
      if (!opened) meadow.openBy(step.x, step.y);
      opened = true;
    };
    return {
      get moment() {
        return moment;
      },
      get through() {
        return through;
      },
      // At the tree and her before it; but where she is, till it cuts.
      look: () => (near ? before(home, 0.1) : spirit),
      step(seconds) {
        clock += seconds;
        since += seconds;
        moment = undefined;
        switch (part) {
          case "goes": {
            if (!near) {
              spirit.chase(step.x, step.y, PACE);
              dim = Math.min(1, Math.max(0, (since - SETS_OFF) / DIMS));
              if (dim < 1) break;
              near = true;
              const from = before(home, DOORSTEP + 1.6, 3.2);
              spirit.stand(from.x, from.y);
              const at = before(home, 0.1);
              cut(at.x, at.y);
            } else dim = Math.max(0, dim - seconds / DIMS);
            const to = wayTo();
            const left = Math.hypot(to.x - spirit.x, to.y - spirit.y) + (to === step ? 0 : 2);
            spirit.chase(to.x, to.y, Math.max(PACE, left / Math.max(0.3, THERE_BY - 1 - since)));
            if (Math.hypot(step.x - spirit.x, step.y - spirit.y) > 1e-3 && since < THERE_BY) break;
            spirit.stand(step.x, step.y);
            dim = 0;
            next("touches");
            break;
          }
          case "touches": {
            const done = lasts(touching);
            moment = "touches";
            if (first) grown = Math.max(grown, Math.min(1, Math.max(0, (through - 0.2) / 0.6)));
            open = Math.min(1, Math.max(0, (through - 0.75) / 0.25));
            if (done) next("enters");
            break;
          }
          case "enters":
          case "leaves": {
            const done = lasts(part === "enters" ? ENTERS : LEAVES);
            moment = part;
            const t = part === "enters" ? through : 1 - through;
            const share = Math.min(1, t / 0.85);
            spirit.stand(step.x + (door.x - step.x) * share, step.y + (door.y - step.y) * share);
            // It closes behind her, and opens before her.
            open = Math.min(1, Math.max(0, (1 - t) / 0.15));
            if (part === "leaves") {
              open = Math.min(1, through / 0.15);
              inside = Math.max(0, 1 - through / 0.15);
            }
            if (!done) break;
            if (part === "enters") {
              open = 0;
              next("sleeps");
            } else {
              spirit.stand(step.x, step.y);
              next("stretches");
            }
            break;
          }
          case "sleeps": {
            moment = "sleeps";
            inside = Math.min(1, inside + seconds / 0.8);
            const { phase, seconds: hour } = meadow.time;
            if (phase !== "dusk") flowers();
            const morning = phase === "day" || (phase === "dawn" && hour >= DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS + WAKES);
            if (since < 1 || (!morning && clock < HOME_MOST)) break;
            flowers();
            next("leaves");
            break;
          }
          case "stretches": {
            moment = "stretches";
            open = Math.max(0, 1 - since / 0.6);
            if (!lasts(STRETCHES)) break;
            [open, moment] = [0, undefined];
            return false;
          }
        }
        return true;
      },
    };
  }

  return {
    get tree() {
      return tree;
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
    get dim() {
      return dim;
    },
    get dooryard() {
      return tree === undefined ? undefined : { ...before(tree, DOORSTEP), radius: DOORYARD };
    },
    due() {
      const night = Math.floor(meadow.ticks / (CYCLE_SECONDS * TICK_HZ));
      if (night === slept || !headsHome(meadow.time)) return undefined;
      const first = tree === undefined;
      tree ??= closestTree(spirit, trees(), meadow.reach);
      if (tree === undefined) return undefined;
      slept = night;
      if (first) meadow.settle(tree.x, tree.y);
      return goHome(tree, first);
    },
    startOver() {
      tree = undefined;
      [grown, open, inside, dim, slept] = [0, 0, 0, 0, -1];
    },
  };
}

// Whether it is time for her to go home.
export function headsHome({ seconds }: TimeOfDay): boolean {
  const falls = DAY_SECONDS + DUSK_SECONDS;
  return seconds >= falls - HEADS_HOME && seconds < falls + TOO_LATE;
}
