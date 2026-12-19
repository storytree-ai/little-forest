import { createBees, type Bees } from "@little-forest/animals/bees";
import { createRabbits, type Rabbits } from "@little-forest/animals/rabbits";
import { createForestHealth, type ForestHealth } from "@little-forest/meadow/health";
import { createMeadow, type Meadow } from "@little-forest/meadow/meadow";

// The forest as the game runs it: the meadow, the bees and rabbits that come to it, and its health, read once a tick
// from all of them. When it has collapsed she can start over: a fresh meadow from the next seed, nothing left of the
// last one, its health calm again, like a Lego tower built anew.
export interface Forest {
  readonly meadow: Meadow;
  readonly bees: Bees;
  readonly rabbits: Rabbits;
  readonly health: ForestHealth;
  // The seed the meadow now growing was drawn from.
  readonly seed: number;
  tick(): void;
  restart(): void;
}

// How big the pools are: the game's own sizes unless the performance harness asks for a crowd; and whether the land's
// own water comes (the stream and the rain's pools), always in the game, which a test of something else may leave out.
export interface ForestSizes {
  maxFlowers?: number;
  bees?: number;
  rabbits?: number;
  landWater?: boolean;
}

export function createForest(first = 1, sizes: ForestSizes = {}): Forest {
  let seed = first;
  const meadow = createMeadow({ seed, maxFlowers: sizes.maxFlowers, landWater: sizes.landWater });
  // The bees and rabbits come and go by themselves, ticked with the meadow: she never places one.
  const bees = createBees(meadow, { seed, most: sizes.bees });
  const rabbits = createRabbits(meadow, { seed, most: sizes.rabbits });
  const health = createForestHealth();
  health.read(meadow, bees, rabbits);
  return {
    meadow,
    bees,
    rabbits,
    health,
    get seed() {
      return seed;
    },
    tick() {
      meadow.tick();
      bees.tick();
      rabbits.tick();
      health.read(meadow, bees, rabbits);
    },
    restart() {
      seed += 1;
      meadow.reset(seed);
      bees.reset(seed);
      rabbits.reset(seed);
      health.reset();
      health.read(meadow, bees, rabbits);
    },
  };
}
