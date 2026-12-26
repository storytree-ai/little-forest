import { TICK_HZ, TICK_SECONDS } from "./clock.ts";
import { BLOOM, GREEN_GROUND, HEALTHY, type Meadow, type Place } from "./meadow.ts";

// Forest health: how balanced the meadow is, read from the simulation and never shown as a number. A reading is a pure
// function of the meadow and its animals (the glade's grass, its plants and how many are wilting or drowning, the
// blooms for each bee, the grass for each rabbit, how many animals are hungry); balance folds it into one level, 0 to
// 1. Health is that level smoothed by a moving average, with its trend (a fast average against the slow one), so noise
// never reads as wobble: stable and wobbling are told apart with hysteresis, two lines rather than one. And when the
// meadow has been bare and empty of animals for a sustained time, untended, it has collapsed: dusk falls gently, until she
// starts over.

// The glade's lushness at which its grass reads bare, and at which it reads lush (all the meadow needs).
export const BARE_LUSHNESS = 0.15;
export const LUSH_LUSHNESS = 0.45;
// The blooms a bee is comfortable with, and the glade's lushness for each rabbit (its grass, shared out).
export const BLOOMS_FOR_A_BEE = 4;
export const LUSHNESS_FOR_A_RABBIT = 0.07;
// The slow moving average's time constant in seconds, which health is, and the fast one's, against which its trend is
// read.
export const SLOW_SECONDS = 20;
export const FAST_SECONDS = 5;
// The forest reads wobbling below WOBBLE_BELOW, or below STEADY_ABOVE while falling faster than FALLING; once wobbling it
// steadies only above STEADY_ABOVE and no longer falling.
export const WOBBLE_BELOW = 0.5;
export const STEADY_ABOVE = 0.65;
export const FALLING = 0.05;
// Collapse: the glade's grass under COLLAPSE_LUSHNESS, no living plant, no animal and no green ground, and no rain falling,
// held for COLLAPSE_AFTER seconds. So long, because a desert can be brought back (contract 3.5): left alone, a forest is
// sand by about a quarter of an hour, and lies so for some minutes more before it ends. Any rain, or any green she makes,
// starts the wait again. Dusk then falls over DUSK_SECONDS.
export const COLLAPSE_LUSHNESS = 0.25;
export const COLLAPSE_AFTER = 300;
export const DUSK_SECONDS = 4;

// What the health reads of the bees or the rabbits: how many there are, and how many of those are hungry or leaving.
export interface Visitors {
  readonly count: number;
  readonly hungry: number;
  // How many more live on elsewhere in the forest, far from her (ADR-0040 D5): they are no trouble, but no collapse.
  readonly away?: number;
}

export interface ForestReading {
  // The glade's mean grass.
  readonly lushness: number;
  // The plants in the meadow, those wilting or drowning, and the healthy blooms.
  readonly flowers: number;
  readonly harmed: number;
  readonly blooms: number;
  readonly bees: number;
  readonly rabbits: number;
  // The hungry animals, bees and rabbits together.
  readonly hungry: number;
  // The animals living elsewhere in the forest, far from her. Plants off the living land are not counted: nothing there
  // grows or dies till she comes back.
  readonly away?: number;
  // Whether any of the living land is green, and whether it is raining: she is bringing it back.
  readonly green?: boolean;
  readonly raining?: boolean;
}

export interface HealthState {
  // The balance, smoothed (0 to 1), and its trend: the fast average less the slow, rising above 0, falling below.
  readonly health: number;
  readonly fast: number;
  readonly trend: number;
  readonly wobbling: boolean;
  // Ticks the meadow has been bare and empty; whether it has collapsed, and how far dusk has fallen since (0 to 1).
  readonly bareTicks: number;
  readonly collapsed: boolean;
  readonly duskTicks: number;
  readonly dusk: number;
}

// The grass of the glade, wherever that is now (the place she is in, ADR-0040 D5), added up.
export function gladeGrass(meadow: Meadow): number {
  const { minX, minY, maxX, maxY } = meadow.place;
  let sum = 0;
  for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) sum += meadow.grass[y * meadow.size + x]!;
  return sum;
}

// Whether any of the living land is green ground, open water aside.
function anyGreen(meadow: Meadow): boolean {
  const { minX, minY, maxX, maxY } = meadow.live;
  for (let y = minY; y < maxY; y += 1) {
    for (let x = minX; x < maxX; x += 1) {
      const cell = y * meadow.size + x;
      if (meadow.ground[cell]! >= GREEN_GROUND && meadow.open[cell] === 0) return true;
    }
  }
  return false;
}

// The glade's lushness: the mean grass over its cells.
export function lushness(meadow: Meadow): number {
  return gladeGrass(meadow) / ((meadow.place.maxX - meadow.place.minX) * (meadow.place.maxY - meadow.place.minY));
}

export function readForest(meadow: Meadow, bees: Visitors, rabbits: Visitors): ForestReading {
  let flowers = 0;
  let harmed = 0;
  let blooms = 0;
  const away = (bees.away ?? 0) + (rabbits.away ?? 0);
  const { minX, minY, maxX, maxY } = meadow.live;
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
    const [x, y] = [meadow.flowerX[flower]!, meadow.flowerY[flower]!];
    if (x < minX || y < minY || x >= maxX || y >= maxY) continue;
    flowers += 1;
    if (meadow.harm(flower) !== HEALTHY) harmed += 1;
    else if (meadow.stage(flower) === BLOOM) blooms += 1;
  }
  return { lushness: lushness(meadow), flowers, harmed, blooms, bees: bees.count, rabbits: rabbits.count, hungry: bees.hungry + rabbits.hungry, away, green: anyGreen(meadow), raining: meadow.weather === "rain" };
}

// How balanced a reading is, 0 to 1: the grass is the ground of it (a bare glade is no forest, whatever else is so), and
// each other trouble pulls it down by up to half: plants wilting or drowning, too few blooms for the bees, too little
// grass for the rabbits, animals going hungry. Nothing there yet is no trouble.
export function balance(reading: ForestReading): number {
  const { lushness, flowers, harmed, blooms, bees, rabbits, hungry } = reading;
  const grass = clamp((lushness - BARE_LUSHNESS) / (LUSH_LUSHNESS - BARE_LUSHNESS));
  const plants = flowers > 0 ? 1 - harmed / flowers : 1;
  const forage = bees > 0 ? clamp(blooms / (bees * BLOOMS_FOR_A_BEE)) : 1;
  const graze = rabbits > 0 ? clamp(lushness / (rabbits * LUSHNESS_FOR_A_RABBIT)) : 1;
  const calm = bees + rabbits > 0 ? 1 - hungry / (bees + rabbits) : 1;
  return grass * [plants, forage, graze, calm].reduce((level, factor) => level * (0.5 + 0.5 * factor), 1);
}

// Whether a reading is of a bare meadow, empty of animals, that nothing is bringing back.
export function bare(reading: ForestReading): boolean {
  if (reading.green || reading.raining) return false;
  return reading.lushness < COLLAPSE_LUSHNESS && reading.flowers === reading.harmed && reading.bees + reading.rabbits + (reading.away ?? 0) === 0;
}

// The health a forest starts from: its first reading, already settled.
export function freshHealth(reading: ForestReading): HealthState {
  const level = balance(reading);
  return { health: level, fast: level, trend: 0, wobbling: level < WOBBLE_BELOW, bareTicks: 0, collapsed: false, duskTicks: 0, dusk: 0 };
}

// The health a tick on: each average moved toward the reading's balance, and what that reads as.
export function nextHealth(state: HealthState, reading: ForestReading): HealthState {
  const level = balance(reading);
  const health = state.health + (level - state.health) * (TICK_SECONDS / SLOW_SECONDS);
  const fast = state.fast + (level - state.fast) * (TICK_SECONDS / FAST_SECONDS);
  const trend = fast - health;
  const wobbling = state.wobbling ? !(health > STEADY_ABOVE && trend > -FALLING) : health < WOBBLE_BELOW || (health < STEADY_ABOVE && trend < -FALLING);
  const bareTicks = bare(reading) ? state.bareTicks + 1 : 0;
  const collapsed = state.collapsed || bareTicks >= COLLAPSE_AFTER * TICK_HZ;
  const duskTicks = collapsed ? state.duskTicks + 1 : 0;
  return { health, fast, trend, wobbling, bareTicks, collapsed, duskTicks, dusk: Math.min(1, duskTicks / (DUSK_SECONDS * TICK_HZ)) };
}

// The game's forest health: a reading folded in each tick. A forest opens mostly dirt (ADR-0038 D3), so its glade's
// grass is read against the lushest it has been: while that is short of lush, it is given the shortfall, so the dirt it
// starts with is no trouble and only grass lost from its best reads as a fall; once she has greened it lush, it is
// read as it is.
export interface ForestHealth {
  readonly health: number;
  readonly trend: number;
  readonly wobbling: boolean;
  readonly collapsed: boolean;
  readonly dusk: number;
  // The last reading taken.
  readonly reading: ForestReading | undefined;
  read(meadow: Meadow, bees: Visitors, rabbits: Visitors): void;
  // Forgets it all, for a fresh forest: the next reading starts it again.
  reset(): void;
}

export function createForestHealth(): ForestHealth {
  let state: HealthState | undefined;
  let last: ForestReading | undefined;
  // The lushest each place she has been has read (ADR-0040 D5): walking out onto barer land is no loss.
  let seen = new WeakMap<Place, number>();
  const settled = (): HealthState => state ?? freshHealth({ lushness: LUSH_LUSHNESS, flowers: 0, harmed: 0, blooms: 0, bees: 0, rabbits: 0, hungry: 0 });
  return {
    get health() {
      return settled().health;
    },
    get trend() {
      return settled().trend;
    },
    get wobbling() {
      return settled().wobbling;
    },
    get collapsed() {
      return settled().collapsed;
    },
    get dusk() {
      return settled().dusk;
    },
    get reading() {
      return last;
    },
    read(meadow, bees, rabbits) {
      const reading = readForest(meadow, bees, rabbits);
      if (state === undefined) seen = new WeakMap();
      const lushest = Math.max(seen.get(meadow.place) ?? 0, reading.lushness);
      seen.set(meadow.place, lushest);
      last = { ...reading, lushness: reading.lushness + Math.max(0, LUSH_LUSHNESS - lushest) };
      state = state === undefined ? freshHealth(last) : nextHealth(state, last);
    },
    reset() {
      state = undefined;
      last = undefined;
    },
  };
}

function clamp(level: number): number {
  return Math.min(1, Math.max(0, level));
}
