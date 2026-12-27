import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import type { Lily } from "@little-forest/meadow/lilies";
import { FLOWER, type Meadow } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";

// The frogs (ADR-0040 D7; Mick, voice.note_acc693593853: "Potentially can add frogs as well"): the swamp's own animal. Never placed
// by her, they come in out of the wider forest from a random spot along its edge (edges.ts) once enough lilies stand on the water,
// hop to them, and live there, from pad to pad, now and then puffing out their throats. When the water goes and the lilies with it
// they show it, sitting low by where it was, and then hop off by the nearest edge. All this is round where she is, as with the
// bees (bees.ts): those she walks far from are gone, and others come wherever she finds, or comes back to, enough lilies.

// The first frog comes once ARRIVE_LILIES grown, healthy lilies have stood for ARRIVE_AFTER seconds; another each time they hold at
// LILIES_PER_FROG for every frog and one more. They are too many for the water left below LEAVE_LILIES_PER_FROG for each, held for
// SAD_AFTER seconds: then one sits sadly for SAD_SECONDS, and leaves, or is glad again if the lilies come back.
export const ARRIVE_LILIES = 6;
export const ARRIVE_AFTER = 60;
export const LILIES_PER_FROG = 3;
export const FROGS_MOST = 5;
export const LEAVE_LILIES_PER_FROG = 1;
export const SAD_AFTER = 5;
export const SAD_SECONDS = 9;
// One hop: how far it goes at most, in cells, and how long it takes; and how long a frog sits between two as it travels.
export const HOP_REACH = 1.15;
export const HOP_SECONDS = 0.5;
const PAUSE = 0.45;
// At home it sits this long, and then hops to another pad within PAD_REACH.
const [SITS_LEAST, SITS_MOST] = [5, 14];
const PAD_REACH = 4;
const CROAK_SECONDS = 2.2;
// A frog's own footprint, and the turns it tries, either way, to hop round what stands in its way.
const FROG = 0.14;
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25, 1.8, -1.8, 2.5, -2.5] as const;

export const COMING = 0;
export const HOME = 1;
export const SAD = 2;
export const LEAVING = 3;
export type FrogState = typeof COMING | typeof HOME | typeof SAD | typeof LEAVING;

export interface Frog {
  readonly id: number;
  readonly state: FrogState;
  // Where it is, in meadow cells, and was a tick ago; which way it faces (radians, from +x toward +y); and how far through a hop it
  // is, 0 to 1, and was: 0 while it sits.
  readonly x: number;
  readonly y: number;
  readonly lastX: number;
  readonly lastY: number;
  readonly heading: number;
  readonly hop: number;
  readonly lastHop: number;
  // Where its hop, or its last, comes down.
  readonly to: { readonly x: number; readonly y: number };
  // The lily it sits on, or is hopping to; none on the ground or swimming.
  readonly pad: Lily | undefined;
  // How long its throat has been puffing, in seconds; 0 while it does not.
  readonly croak: number;
}
interface Living {
  id: number;
  state: FrogState;
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  heading: number;
  hop: number;
  lastHop: number;
  pad: Lily | undefined;
  croak: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  // Until it hops again; until it is sad no more; the lily it makes for; and hops in a row that got it no nearer.
  wait: number;
  sad: number;
  goal: Lily | undefined;
  stuck: number;
}

export interface Frogs {
  readonly frogs: readonly Frog[];
  // The grown, healthy lilies in her sight, as last counted.
  readonly lilies: number;
  tick(): void;
  // A heron has it (herons.ts): it is gone from the pond.
  take(id: number): void;
  reset(seed: number): void;
  // For the performance harness only, never her play: a frog already here, at (x, y).
  crowdIn(x: number, y: number): void;
}

export function createFrogs(meadow: Meadow, { seed = 1 }: { seed?: number } = {}): Frogs {
  const edge = forestEdge(meadow.size);
  let random = mulberry32(seed);
  let frogs: Living[] = [];
  let nextId = 1;
  let lilies = 0;
  let fedTicks = 0;
  let sadTicks = 0;

  const good = (lily: Lily): boolean => lily.growth >= 0.8 && lily.health > 0.6;
  // One with a flower on it leaves no room to sit.
  const seat = (lily: Lily): boolean => good(lily) && lily.flower === 0;
  const seen = (at: { x: number; y: number }): boolean => !edge.beyond(at.x, at.y);
  const free = (lily: Lily, frog: Living): boolean => frogs.every((other) => other === frog || (other.pad?.id !== lily.id && other.goal?.id !== lily.id));
  const wet = (x: number, y: number): boolean => meadow.open[Math.floor(y) * meadow.size + Math.floor(x)] === 1;

  // Whether a frog may come down at (x, y): on the water, or on ground with nothing on it; the river's dry bed will do.
  function lands(x: number, y: number): boolean {
    return wet(x, y) || meadow.river?.within(x, y) === true || meadow.fits(x, y, FROG);
  }
  // Whether it may pass over (x, y): anything but what stands tall there.
  function clear(x: number, y: number): boolean {
    for (const thing of meadow.still) if (thing.solid !== false && Math.hypot(thing.x - x, thing.y - y) < thing.radius + FROG) return false;
    let free = true;
    meadow.flowersNear(x, y, 0.6, (plant) => {
      if (meadow.flowerKind[plant] !== FLOWER && Math.hypot(meadow.flowerX[plant]! - x, meadow.flowerY[plant]! - y) < 0.4) free = false;
    });
    return free;
  }

  function enter(x: number, y: number, state: FrogState): Living {
    const frog: Living = { id: nextId, state, x, y, lastX: x, lastY: y, heading: 0, hop: 0, lastHop: 0, pad: undefined, croak: 0, from: { x, y }, to: { x, y }, wait: 0, sad: 0, goal: undefined, stuck: 0 };
    nextId += 1;
    frogs.push(frog);
    return frog;
  }

  function leap(frog: Living, x: number, y: number, pad?: Lily): void {
    frog.heading = Math.atan2(y - frog.y, x - frog.x);
    frog.from = { x: frog.x, y: frog.y };
    frog.to = { x, y };
    frog.pad = pad;
    frog.hop = 1e-6;
    frog.croak = 0;
  }

  // A hop toward (x, y), round what is in the way.
  function toward(frog: Living, x: number, y: number, pad?: Lily): void {
    const away = Math.hypot(x - frog.x, y - frog.y);
    if (away <= HOP_REACH) return leap(frog, x, y, pad);
    const way = Math.atan2(y - frog.y, x - frog.x);
    const long = HOP_REACH * (0.75 + 0.25 * random());
    // Turned back again and again, it tries wider ways round.
    for (const turn of frog.stuck > 3 ? [...TURNS].slice(5) : TURNS) {
      const [dx, dy] = [Math.cos(way + turn) * long, Math.sin(way + turn) * long];
      const [tx, ty] = [frog.x + dx, frog.y + dy];
      if (!lands(tx, ty) || !clear(tx, ty) || !clear(frog.x + dx / 2, frog.y + dy / 2)) continue;
      frog.stuck = away - Math.hypot(x - tx, y - ty) < 0.2 * long ? frog.stuck + 1 : Math.max(0, frog.stuck - 1);
      return leap(frog, tx, ty);
    }
    // Hemmed in, it hops over.
    leap(frog, frog.x + Math.cos(way) * long, frog.y + Math.sin(way) * long);
  }

  function nearestPad(frog: Living, reach: number, not?: Lily): Lily | undefined {
    let found: Lily | undefined;
    let best = reach;
    for (const lily of meadow.lilies) {
      const away = Math.hypot(lily.x - frog.x, lily.y - frog.y);
      if (away < best && seat(lily) && lily.id !== not?.id && seen(lily) && free(lily, frog)) [found, best] = [lily, away];
    }
    return found;
  }

  // Another pad near by, any of them.
  function otherPad(frog: Living): Lily | undefined {
    const near = meadow.lilies.filter((lily) => seat(lily) && lily.id !== frog.pad?.id && Math.hypot(lily.x - frog.x, lily.y - frog.y) < PAD_REACH && free(lily, frog));
    return near[Math.floor(random() * near.length)];
  }

  // Sitting done, what it does next; whether it has gone.
  function decide(frog: Living): boolean {
    frog.wait = PAUSE * (0.7 + 0.6 * random());
    if (frog.state === LEAVING) {
      if (edge.beyond(frog.x, frog.y)) return true;
      const out = edge.nearest(frog.x, frog.y);
      toward(frog, out.x + (out.x - frog.x) * 0.1, out.y + (out.y - frog.y) * 0.1);
      return false;
    }
    if (frog.state === SAD) return false;
    if (frog.goal !== undefined && !meadow.lilies.some((lily) => lily.id === frog.goal!.id && good(lily))) frog.goal = undefined;
    const pad = frog.pad !== undefined && good(frog.pad) ? frog.pad : undefined;
    if (frog.goal === undefined) {
      if (frog.state === COMING || pad === undefined) frog.goal = nearestPad(frog, Infinity);
      // At home it puffs its throat, or moves on to another pad.
      else if (random() < 0.55) {
        frog.croak = TICK_SECONDS;
        frog.wait = CROAK_SECONDS + SITS_LEAST * random();
        return false;
      } else frog.goal = otherPad(frog);
    }
    if (frog.goal === undefined) frog.wait = sits();
    else toward(frog, frog.goal.x, frog.goal.y, frog.goal);
    return false;
  }
  const sits = (): number => SITS_LEAST + (SITS_MOST - SITS_LEAST) * random();

  function tick(): void {
    edge.centreOn(meadow.focus.x, meadow.focus.y);
    const { live } = meadow;
    if (frogs.length > 0) frogs = frogs.filter(({ x, y }) => x > live.minX + 1 && y > live.minY + 1 && x < live.maxX - 1 && y < live.maxY - 1);
    lilies = 0;
    for (const lily of meadow.lilies) if (good(lily) && seen(lily)) lilies += 1;
    let [staying, sad] = [0, 0];
    for (const frog of frogs) {
      if (!seen(frog) && frog.state === HOME) continue;
      if (frog.state !== LEAVING) staying += 1;
      if (frog.state === SAD) sad += 1;
    }

    fedTicks = lilies >= ARRIVE_LILIES && lilies >= LILIES_PER_FROG * (staying + 1) && staying < FROGS_MOST && frogs.length < 2 * FROGS_MOST ? fedTicks + 1 : 0;
    if (fedTicks >= ARRIVE_AFTER * TICK_HZ) {
      fedTicks = 0;
      const from = edge.along(random());
      enter(from.x, from.y, COMING);
    }
    sadTicks = staying - sad > 0 && lilies < LEAVE_LILIES_PER_FROG * staying ? sadTicks + 1 : 0;
    if (sadTicks >= SAD_AFTER * TICK_HZ) {
      sadTicks = 0;
      const saddened = frogs.find((frog) => (frog.state === HOME || frog.state === COMING) && seen(frog) && (frog.pad === undefined || !good(frog.pad))) ?? frogs.find((frog) => frog.state === HOME || frog.state === COMING);
      if (saddened !== undefined) Object.assign(saddened, { state: SAD, sad: SAD_SECONDS, goal: undefined, croak: 0 });
    }
    const enough = lilies >= LILIES_PER_FROG * staying && lilies > 0;

    let gone = false;
    for (const frog of frogs) {
      [frog.lastX, frog.lastY, frog.lastHop] = [frog.x, frog.y, frog.hop >= 1 ? 0 : frog.hop];
      if (frog.hop >= 1) frog.hop = 0;
      if (frog.hop > 0) {
        frog.hop = Math.min(1, frog.hop + TICK_SECONDS / HOP_SECONDS);
        frog.x = frog.from.x + (frog.to.x - frog.from.x) * frog.hop;
        frog.y = frog.from.y + (frog.to.y - frog.from.y) * frog.hop;
        if (frog.hop < 1 || frog.pad === undefined) continue;
        frog.goal = undefined;
        if (frog.state === COMING) frog.state = HOME;
        frog.wait = sits();
        continue;
      }
      if (frog.croak > 0) frog.croak = frog.croak + TICK_SECONDS > CROAK_SECONDS ? 0 : frog.croak + TICK_SECONDS;
      // Its pad withered away under it.
      if (frog.pad !== undefined && frog.pad.health <= 0) frog.pad = undefined;
      if (frog.state === SAD) {
        frog.sad -= TICK_SECONDS;
        if (enough) frog.state = COMING;
        else if (frog.sad <= 0) [frog.state, frog.wait] = [LEAVING, 0];
        else continue;
      }
      frog.wait -= TICK_SECONDS;
      if (frog.wait <= 0 && decide(frog)) [frog.id, gone] = [-1, true];
    }
    if (gone) frogs = frogs.filter(({ id }) => id !== -1);
  }

  return {
    get frogs() {
      return frogs;
    },
    get lilies() {
      return lilies;
    },
    tick,
    take(id) {
      frogs = frogs.filter((frog) => frog.id !== id);
    },
    reset(fresh) {
      random = mulberry32(fresh);
      frogs = [];
      nextId = 1;
      lilies = fedTicks = sadTicks = 0;
    },
    crowdIn(x, y) {
      enter(x, y, HOME).wait = sits();
    },
  };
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
