import { BEE, BUTTERFLY, CIRCLING, FOND_STEPS, SETTLED } from "@little-forest/animals/bees";
import { DASHING, FOX_FOND_STEPS, FOX_LEAVES, HOLDING, POUNCING, SAFE_WITHIN, SHOOED, VISITING, WATCHING } from "@little-forest/animals/foxes";
import { FISH_FOND_STEPS } from "@little-forest/animals/fish";
import { BESIDE, FROG_FOND_STEPS } from "@little-forest/animals/frogs";
import { HERON_FOND_STEPS } from "@little-forest/animals/herons";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { GREEN_GROUND, type Weather } from "@little-forest/meadow/meadow";

import { leaveAlone, type LeftAlone } from "./src/left-alone.ts";

// The forest's long runs (contract_96bebea3bd81, 4.3; ADR-0051 D10, D11; Mick, voice.note_1bbda09b7d57: "if you do leave the forest raining the whole time, you
// know we want flooding. You leave it sunny the whole time ... the whole thing just becomes desert. But ... if you had a standard
// rain and sun cycle, then ... it should just stay in balance"). The whole forest, every animal in it, left alone and sped up:
// she works by herself, nobody taps. Each run says what it saw, and what of it is not where nature would lead.
//
// A new animal or mechanic adds its own run to RUNS: what it does to the forest over a long time, and that it lasts, or goes, as it
// should. It is in the forest of the runs here already (forest.ts), so these say whether the outcomes still come with it there.

export interface Outcome {
  readonly saw: string;
  readonly wrong: readonly string[];
}
export interface Run {
  readonly name: string;
  readonly seeds: readonly number[];
  run(seed: number): Outcome;
}

// Of the land living round her, the river aside: shares, 0 to 1, but for the plants and rabbits, counted.
interface Look {
  readonly green: number;
  readonly sand: number;
  readonly flooded: number;
  readonly mud: number;
  readonly grass: number;
  // Green in her view, this near her.
  readonly nearGreen: number;
  readonly plants: number;
  readonly rabbits: number;
}
const NEAR = 11;

function look({ forest: { meadow, rabbits }, spirit }: LeftAlone): Look {
  const { live, size, river } = meadow;
  let [land, green, sand, flooded, mud, grass, near, nearGreen, plants] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let y = live.minY; y < live.maxY; y += 1) {
    for (let x = live.minX; x < live.maxX; x += 1) {
      if (river!.within(x + 0.5, y + 0.5)) continue;
      const cell = y * size + x;
      const isGreen = meadow.open[cell] !== 1 && meadow.ground[cell]! >= GREEN_GROUND;
      land += 1;
      grass += meadow.grass[cell]!;
      if (isGreen) green += 1;
      if (meadow.open[cell] === 1) flooded += 1;
      if (meadow.desert[cell] === 1) sand += 1;
      if (muddy(meadow, cell)) mud += 1;
      if (Math.hypot(x + 0.5 - spirit.x, y + 0.5 - spirit.y) > NEAR) continue;
      near += 1;
      if (isGreen) nearGreen += 1;
    }
  }
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
    const [x, y] = [meadow.flowerX[plant]!, meadow.flowerY[plant]!];
    if (x >= live.minX && y >= live.minY && x < live.maxX && y < live.maxY) plants += 1;
  }
  return { green: green / land, sand: sand / land, flooded: flooded / land, mud: mud / land, grass: grass / land, nearGreen: nearGreen / near, plants, rabbits: rabbits.count };
}
const muddy = (meadow: LeftAlone["forest"]["meadow"], cell: number): boolean => meadow.wetEarth[cell]! > 0.5 && meadow.ground[cell]! < 0.2;

// Lives this many minutes, looked at every EVERY seconds.
const EVERY = 10;
function live(alone: LeftAlone, minutes: number): Look[] {
  const looks: Look[] = [];
  for (let second = 1; second <= minutes * 60; second += 1) {
    for (let tick = 0; tick < TICK_HZ; tick += 1) alone.tick();
    if (second % EVERY === 0) looks.push(look(alone));
  }
  return looks;
}
const LAST = 60 / EVERY;

const most = (looks: readonly Look[], of: keyof Look): number => Math.max(...looks.map((at) => at[of]));
const least = (looks: readonly Look[], of: keyof Look): number => Math.min(...looks.map((at) => at[of]));
const mean = (looks: readonly Look[], of: keyof Look): number => looks.reduce((sum, at) => sum + at[of], 0) / looks.length;
const pc = (share: number): string => `${Math.round(share * 100)}%`;
const span = (looks: readonly Look[], of: keyof Look, say: (level: number) => string = pc): string => `${say(least(looks, of))} to ${say(most(looks, of))}`;

function judge(alone: LeftAlone, saw: string, holds: Record<string, boolean>): Outcome {
  const all = { ...holds, "the forest has not ended": !alone.forest.health.collapsed };
  return { saw, wrong: Object.entries(all).filter(([, held]) => !held).map(([what]) => what) };
}

// How long a forest lives in ordinary weather before its weather is kept on: long enough to have grown up out of the desert it opens as.
const GROWS_UP = 16;
const HOUR = 60;
const RAIN_KEPT = 20;
const SUN_KEPT = 30;
// Natural rain comes within ten minutes of letting the weather go (weather-cycle.ts), and this long after it began the land is back.
const RAIN_COMES = 11;
const COMES_BACK = 10;
// A child at the river: how often she is tapped back to it, and how often, and for how long, the rain is held on, in minutes.
const BACK_EVERY = 5;
const RAIN_EVERY = 5;
const RAIN_FOR = 1.5;
// Rabbits brought in at once for the foxes, enough for a family to come.
const CROWD = 8;

function grown(seed: number): { alone: LeftAlone; before: Look[] } {
  const alone = leaveAlone(seed);
  live(alone, GROWS_UP - 6);
  return { alone, before: live(alone, 6) };
}
// Dry ground on the river's bank, where most of its fish and its lilies are, not far from where she is: where a tap might take her to look at them.
function onTheBank({ forest: { meadow, fish }, spirit }: LeftAlone): { x: number; y: number } {
  const { live, size } = meadow;
  const river = meadow.river!;
  let [found, best]: [{ x: number; y: number }, number] = [{ x: spirit.x, y: spirit.y }, -Infinity];
  for (let y = live.minY + 6.5; y < live.maxY - 6; y += 1) {
    for (let x = live.minX + 6.5; x < live.maxX - 6; x += 1) {
      if (meadow.open[Math.floor(y) * size + Math.floor(x)] === 1 || river.within(x, y)) continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => river.within(x + 1.5 * i!, y + 1.5 * j!))) continue;
      const by = (all: readonly { x: number; y: number }[]): number => all.filter((one) => Math.hypot(one.x - x, one.y - y) < 6).length;
      const score = 5 * Math.min(4, by(fish.fish)) + 2 * Math.min(8, by(meadow.lilies)) - 0.3 * Math.hypot(x - spirit.x, y - spirit.y);
      if (score > best) [found, best] = [{ x, y }, score];
    }
  }
  return found;
}
function keep({ forest: { meadow } }: LeftAlone, weather: Weather): void {
  meadow.switchTo(weather);
}

export const RUNS: readonly Run[] = [
  {
    name: "ordinary weather",
    seeds: [1, 2, 7],
    run(seed) {
      const { alone, before } = grown(seed);
      const looks = [...before, ...live(alone, HOUR - GROWS_UP)];
      // Ten minutes at a time, how much the green came and went.
      const moved: number[] = [];
      for (let k = 0; k + 10 * LAST <= looks.length; k += 10 * LAST) {
        const spell = looks.slice(k, k + 10 * LAST);
        moved.push(most(spell, "green") - least(spell, "green"));
      }
      const saw = `green ${span(looks, "green")}, sand at most ${pc(most(looks, "sand"))}, water at most ${pc(most(looks, "flooded"))}, plants ${span(looks, "plants", String)}, rabbits ${span(looks, "rabbits", String)}; green moves ${moved.map(pc).join(", ")} in each ten minutes`;
      return judge(alone, saw, {
        "never bare": least(looks, "green") > 0.35 && least(looks, "grass") > 0.3 && least(looks, "plants") > 60,
        "never overrun": most(looks, "green") < 0.95 && most(looks, "plants") < 300,
        "never mostly sand or water": most(looks, "sand") < 0.3 && most(looks, "flooded") < 0.28,
        "always changing a little": moved.every((by) => by > 0.04),
        "rabbits live in it all along": least(looks, "rabbits") >= 1,
      });
    },
  },
  {
    name: "rain kept on",
    seeds: [1, 2, 7],
    run(seed) {
      const { alone, before } = grown(seed);
      keep(alone, "rain");
      const rain = live(alone, RAIN_KEPT);
      const flood = rain.slice(-2 * LAST);
      alone.forest.meadow.releaseWeather();
      const after = live(alone, RAIN_COMES + 1);
      const back = after.slice(-4 * LAST);
      const saw = `water ${pc(mean(before, "flooded"))} before, ${pc(mean(flood, "flooded"))} after ${RAIN_KEPT} minutes of it (at most ${pc(most(rain, "flooded"))}); then in ordinary weather water ${pc(mean(back, "flooded"))}, green ${pc(mean(back, "green"))}`;
      return judge(alone, saw, {
        "it floods": mean(flood, "flooded") > 0.25 && mean(flood, "flooded") > 1.5 * mean(before, "flooded"),
        "never the whole map": most(rain, "flooded") < 0.5,
        "the flood goes back": mean(back, "flooded") < 0.7 * mean(flood, "flooded"),
        "the forest comes back": mean(back, "green") > 0.6,
      });
    },
  },
  {
    name: "sun kept on",
    seeds: [1, 2, 7],
    run(seed) {
      const { alone, before } = grown(seed);
      const { meadow } = alone.forest;
      keep(alone, "clear");
      const sun = live(alone, SUN_KEPT);
      const end = sun.slice(-2 * LAST);
      const desert = sun.at(-1)!;
      meadow.releaseWeather();
      let waited = 0;
      while (meadow.weather !== "rain" && waited < RAIN_COMES * 60) {
        live(alone, 1 / 60);
        waited += 1;
      }
      // The land that is sand, all but whole, a second into the rain, and how much of it is mud before it is green.
      const sand: number[] = [];
      const area = meadow.live;
      for (let y = area.minY; y < area.maxY; y += 1) for (let x = area.minX; x < area.maxX; x += 1) if (meadow.desert[y * meadow.size + x]! > 0.9 && !meadow.river!.within(x + 0.5, y + 0.5)) sand.push(y * meadow.size + x);
      const [mud, greened] = [new Set<number>(), new Set<number>()];
      let through = 0;
      const after: Look[] = [];
      for (let second = 0; second < COMES_BACK * 60; second += 1) {
        live(alone, 1 / 60);
        if (second % EVERY === 0) after.push(look(alone));
        for (const cell of sand) {
          if (greened.has(cell)) continue;
          if (muddy(meadow, cell)) mud.add(cell);
          if (meadow.ground[cell]! < GREEN_GROUND) continue;
          greened.add(cell);
          if (mud.has(cell)) through += 1;
        }
      }
      const back = after.slice(-4 * LAST);
      const saw = `after ${SUN_KEPT} minutes of it sand ${pc(mean(end, "sand"))}, green ${pc(mean(end, "green"))} (${pc(mean(end, "nearGreen"))} in her view; ${pc(mean(before, "green"))} before), plants ${desert.plants}; ordinary rain came ${(waited / 60).toFixed(1)} minutes on: ${pc(mud.size / sand.length)} of the sand went to mud, ${pc(through / Math.max(1, greened.size))} of what greened went through it; ${COMES_BACK} minutes on green ${pc(mean(back, "green"))}, plants ${after.at(-1)!.plants}`;
      return judge(alone, saw, {
        "it turns to desert": mean(end, "sand") > 0.55 && mean(end, "green") < 0.25,
        "where she is too": mean(end, "nearGreen") < 0.28,
        "ordinary rain comes": meadow.weather === "rain" || waited < RAIN_COMES * 60,
        "mud before growth": mud.size > 0.8 * sand.length && through > 0.8 * greened.size,
        "the forest comes back": mean(back, "green") > 0.45 && mean(back, "sand") < 0.15 && after.at(-1)!.plants > 60,
      });
    },
  },
  {
    // ADR-0052 D5: they come to her in the end, whatever forest she is in, and the flowers they leave for it do no worse.
    name: "bees and butterflies grow fond of her",
    seeds: [1, 2, 7],
    run(seed) {
      const alone = leaveAlone(seed);
      const { bees, meadow } = alone.forest;
      const kinds = [["bees", BEE], ["butterflies", BUTTERFLY]] as const;
      // The minute each step began, by kind; and the seconds one was circling her or on her, of those either might have been.
      const began: number[][] = [[0], [0]];
      let [about, fond, fell] = [0, 0, false];
      const looks: Look[] = [];
      for (let second = 1; second <= HOUR * 60; second += 1) {
        const was = kinds.map(([, kind]) => bees.fondness(kind));
        for (let tick = 0; tick < TICK_HZ; tick += 1) alone.tick();
        kinds.forEach(([, kind], k) => {
          fell ||= bees.fondness(kind) < was[k]!;
          const next = FOND_STEPS[kind][began[k]!.length];
          if (next !== undefined && bees.fondness(kind) >= next.from) began[k]!.push(second / 60);
        });
        if (began.some((steps) => steps.length > 2)) {
          fond += 1;
          const states = bees.state.subarray(0, bees.count);
          if (states.includes(CIRCLING) || states.includes(SETTLED)) about += 1;
        }
        if (second > GROWS_UP * 60 && second % EVERY === 0) looks.push(look(alone));
      }
      const said = kinds.map(([name], k) => `${name} at ease with her, then circling her, then settling on her at ${began[k]!.slice(1).map((minute) => minute.toFixed(0)).join(", ")} minutes`).join("; ");
      const saw = `${said}; from then one is about her ${pc(about / Math.max(1, fond))} of the time; plants ${span(looks, "plants", String)}, ${bees.count} bees and butterflies at the end among ${bees.blooms} blooms`;
      return judge(alone, saw, {
        "each kind goes through every step": began.every((steps, k) => steps.length === FOND_STEPS[kinds[k]![1]].length),
        "slowly": began.every((steps) => steps[2]! > 12 && steps[3]! > 20),
        "never falling": !fell,
        "only now and then about her": about / Math.max(1, fond) < 0.5,
        "the flowers live on, and they among them": least(looks, "plants") > 60 && bees.count > 0 && meadow.flowerCount > 0,
      });
    },
  },
  {
    // ADR-0052 D5: a child who likes the river, tapping her back to its bank every BACK_EVERY minutes and holding the rain on now and
    // then, for its pools and its fish; between, she is left to herself. They all come to her in the end, and the frogs, the fish and the
    // herons live on together.
    name: "frogs, fish and herons grow fond of her",
    seeds: [1, 2, 7],
    run(seed) {
      const { alone } = grown(seed);
      const { frogs, fish, herons } = alone.forest;
      const kinds = [["frogs", frogs, FROG_FOND_STEPS], ["fish", fish, FISH_FOND_STEPS], ["herons", herons, HERON_FOND_STEPS]] as const;
      // The minute after she came that each step began, by kind; those here, the most seconds on end with none; and what the herons did.
      const began: number[][] = kinds.map(() => [0]);
      const none = { frogs: 0, fish: 0 };
      const gone = { frogs: 0, fish: 0 };
      let [fell, beside, visits, caught, here, holds] = [false, 0, 0, 0, false, false];
      const looks: Look[] = [];
      for (let second = 1; second <= HOUR * 60; second += 1) {
        if (second % (BACK_EVERY * 60) === 1) alone.play.tap({ ...onTheBank(alone), flower: -1 });
        if (second % (RAIN_EVERY * 60) === 1) keep(alone, "rain");
        if (second % (RAIN_EVERY * 60) === RAIN_FOR * 60) alone.forest.meadow.releaseWeather();
        const was = kinds.map(([, kind]) => kind.fondness);
        for (let tick = 0; tick < TICK_HZ; tick += 1) {
          alone.tick();
          const { heron } = herons;
          if (heron !== undefined && !here) visits += 1;
          if (heron?.prey !== undefined && !holds) caught += 1;
          [here, holds] = [heron !== undefined, heron?.prey !== undefined];
        }
        kinds.forEach(([, kind, steps], k) => {
          fell ||= kind.fondness < was[k]!;
          const next = steps[began[k]!.length];
          if (next !== undefined && kind.fondness >= next.from) began[k]!.push(second / 60);
        });
        if (frogs.frogs.some(({ state }) => state === BESIDE)) beside += 1;
        gone.frogs = frogs.frogs.length === 0 ? gone.frogs + 1 : 0;
        gone.fish = fish.fish.length === 0 ? gone.fish + 1 : 0;
        [none.frogs, none.fish] = [Math.max(none.frogs, gone.frogs), Math.max(none.fish, gone.fish)];
        if (second % EVERY === 0) looks.push(look(alone));
      }
      const said = kinds.map(([name], k) => `${name} ${began[k]!.slice(1).map((minute) => minute.toFixed(0)).join(", ")}`).join("; ");
      const saw = `minutes by the river till they were used to her, then came to her: ${said}; a frog was out by her ${pc(beside / (HOUR * 60))} of the hour; ${visits} herons came and caught ${caught}; at the end ${frogs.frogs.length} frogs and ${fish.fish.length} fish, and never none for longer than ${(none.frogs / 60).toFixed(1)} and ${(none.fish / 60).toFixed(1)} minutes; plants ${span(looks, "plants", String)}`;
      return judge(alone, saw, {
        "each kind goes through every step": began.every((steps, k) => steps.length === kinds[k]![2].length),
        "slowly": began.every((steps) => steps[2]! > 8),
        "never falling": !fell,
        "a frog only now and then out by her": beside > 0 && beside / (HOUR * 60) < 0.35,
        "neither frogs nor fish wiped out": frogs.frogs.length > 0 && fish.fish.length > 0 && Math.max(none.frogs, none.fish) < 15 * 60,
        "the herons go on hunting": caught >= 2,
        "the plants live on": least(looks, "plants") > 60,
      });
    },
  },
  {
    // ADR-0052 D6: no fox hunts close to her, and yet they feed, and they and the rabbits live on together. A forest left alone may be an hour
    // without rabbits enough for a fox, so this one is given a crowd of them once it has grown up.
    name: "foxes and rabbits, and her safe space",
    seeds: [1, 2, 7],
    run(seed) {
      const { alone } = grown(seed);
      const { rabbits, foxes } = alone.forest;
      for (let k = 0; k < CROWD; k += 1) rabbits.crowdIn(alone.spirit.x + 3 * Math.cos(k), alone.spirit.y + 3 * Math.sin(k));
      const was = new Map<number, number>();
      const did = { hunts: 0, shooed: 0, visits: 0, close: 0 };
      const steps = [0];
      let [here, hungriest, fewest, most, first, taken, left, fell] = [0, 0, Infinity, 0, 0, 0, Infinity, false];
      for (let second = 1; second <= HOUR * 60; second += 1) {
        const fond = foxes.fondness;
        for (let tick = 0; tick < TICK_HZ; tick += 1) {
          alone.tick();
          const scene = foxes.scene !== undefined;
          if (scene) first = foxes.taken + 1;
          if (foxes.taken > taken) [taken, left] = [foxes.taken, Math.min(left, rabbits.near)];
          for (const fox of foxes.foxes) {
            const near = Math.hypot(fox.x - alone.spirit.x, fox.y - alone.spirit.y) <= SAFE_WITHIN;
            // Told of where she was a tick ago, it has a step's grace.
            if (!scene && near && ([WATCHING, DASHING, POUNCING] as number[]).includes(fox.state) && fox.since > 0.2) did.close += 1;
            if (was.get(fox.id) === fox.state) continue;
            was.set(fox.id, fox.state);
            if (scene) continue;
            if (fox.state === DASHING) did.hunts += 1;
            if (fox.state === SHOOED) did.shooed += 1;
            if (fox.state === VISITING) did.visits += 1;
            if (fox.state === HOLDING && near) did.close += 1;
          }
        }
        fell ||= foxes.fondness < fond;
        const next = FOX_FOND_STEPS[steps.length];
        if (next !== undefined && foxes.fondness >= next.from) steps.push(second / 60);
        if (foxes.foxes.length === 0) continue;
        here += 1;
        for (const { hunger } of foxes.foxes) hungriest = Math.max(hungriest, hunger);
        [fewest, most] = [Math.min(fewest, rabbits.count), Math.max(most, rabbits.count)];
      }
      const fed = foxes.taken - first;
      const saw = `foxes lived there ${(here / 60).toFixed(0)} minutes of ${HOUR}, with ${fewest} to ${most} rabbits, ${left} or more left near as one was taken; after the first scene ${did.hunts} hunts away from her caught ${fed}, ${did.close} close to her, ${did.shooed} tried and were shooed, the longest without food ${(hungriest / 60).toFixed(0)} minutes; ${did.visits} visits to her, used to her and then fond of her at ${steps.slice(1).map((minute) => minute.toFixed(0)).join(", ")} minutes; ${rabbits.count} rabbits at the end`;
      return judge(alone, saw, {
        "foxes live there a good while": here > 15 * 60,
        "none hunts close to her": did.close === 0,
        "now and then one is shooed": did.shooed >= 1 && did.shooed <= 10,
        "away from her they still feed": fed >= 1 && did.hunts > fed,
        "none is taken from the last few rabbits, and they live on, and never overrun it": left >= FOX_LEAVES && fewest >= 1 && rabbits.count >= 2 && most <= 25,
        "they come to see her, and grow used to her": did.visits >= 3 && steps.length >= 2 && steps[1]! > 5,
        "never falling": !fell,
      });
    },
  },
];
