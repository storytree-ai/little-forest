import { createBees, type Bees } from "@little-forest/animals/bees";
import { createFish, type Fishes } from "@little-forest/animals/fish";
import { createFoxes, type Foxes } from "@little-forest/animals/foxes";
import { createFrogs, type Frogs } from "@little-forest/animals/frogs";
import { createHerons, type Herons } from "@little-forest/animals/herons";
import { createRabbits, type Rabbits, type RabbitsOptions } from "@little-forest/animals/rabbits";
import { createForestHealth, type ForestHealth, type Visitors } from "@little-forest/meadow/health";
import { createMeadow, FOREST_SIZE, type Meadow } from "@little-forest/meadow/meadow";

// The forest as the game runs it: the meadow, the bees, rabbits, foxes, frogs, fish and herons that come to it, and its health, read once a tick
// from all of them. When it has collapsed she can start over: a fresh meadow from the next seed, nothing left of the
// last one, its health calm again, like a Lego tower built anew.
export interface Forest {
  readonly meadow: Meadow;
  readonly bees: Bees;
  readonly rabbits: Rabbits;
  readonly foxes: Foxes;
  readonly frogs: Frogs;
  readonly fish: Fishes;
  readonly herons: Herons;
  readonly health: ForestHealth;
  // The seed the meadow now growing was drawn from.
  readonly seed: number;
  tick(): void;
  restart(): void;
}

// How big the map is, the whole forest she walks (ADR-0040 D5) unless a test or a picture check asks for the one-screen
// meadow; how big the pools are: the game's own sizes unless the performance harness asks for a crowd; and whether the land's
// own water comes (the rain's pools), always in the game, which a test of something else may leave out.
export interface ForestSizes {
  size?: number;
  maxFlowers?: number;
  bees?: number;
  rabbits?: number;
  landWater?: boolean;
  // Whether foxes come, always in the game, which a check of something else may leave out; and whether she can watch the first
  // one's scene now.
  foxes?: boolean;
  audience?: () => boolean;
  // Where she is, for the animals to keep from or come to, asked each tick; undefined while an event has her.
  her?: RabbitsOptions["her"];
  // Whether it opens as desert (ADR-0046 D6), for her opening dance to wake (opening.ts): always in the game and at every start
  // over, but a check of something else, a one-screen meadow or the performance harness opens green.
  desert?: boolean;
  // Whether herons come: always in the game, but the performance harness stands its own.
  herons?: boolean;
}

export function createForest(first = 1, sizes: ForestSizes = {}): Forest {
  let seed = first;
  const meadow = createMeadow({ seed, size: sizes.size ?? FOREST_SIZE, maxFlowers: sizes.maxFlowers, landWater: sizes.landWater, desert: sizes.desert });
  // The bees and rabbits come and go by themselves, ticked with the meadow: she never places one.
  const bees = createBees(meadow, { seed, most: sizes.bees, her: sizes.her });
  const rabbits = createRabbits(meadow, { seed, most: sizes.rabbits, her: sizes.her });
  const foxes = createFoxes(meadow, rabbits, { seed, audience: sizes.audience, her: sizes.her });
  const frogs = createFrogs(meadow, { seed, her: sizes.her });
  const fish = createFish(meadow, { seed, her: sizes.her });
  const herons = createHerons(meadow, frogs, fish, { seed, her: sizes.her });
  const health = createForestHealth();
  // Its health is of what lives round her; the rabbits far off are only known to live on.
  const read = (): void => {
    const near: Visitors = { count: rabbits.near, hungry: rabbits.hungry, away: rabbits.count - rabbits.near };
    health.read(meadow, bees, near);
  };
  read();
  return {
    meadow,
    bees,
    rabbits,
    foxes,
    frogs,
    fish,
    herons,
    health,
    get seed() {
      return seed;
    },
    tick() {
      meadow.tick();
      bees.tick();
      rabbits.tick();
      if (sizes.foxes !== false) foxes.tick();
      frogs.tick();
      fish.tick();
      if (sizes.herons !== false) herons.tick();
      read();
    },
    restart() {
      seed += 1;
      meadow.reset(seed);
      bees.reset(seed);
      rabbits.reset(seed);
      foxes.reset(seed);
      frogs.reset(seed);
      fish.reset(seed);
      herons.reset(seed);
      health.reset();
      read();
    },
  };
}
