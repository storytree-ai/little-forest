import { FISH_MOST } from "@little-forest/animals/fish";
import { FROGS_MOST } from "@little-forest/animals/frogs";
import { LILIES_MOST } from "@little-forest/meadow/lilies";
import { FLOWER } from "@little-forest/meadow/meadow";

import { createForest, type Forest, type ForestSizes } from "./forest.ts";

// The performance harness's crowd (?crowd, or ?crowd=animals:plants): the forest at the count the research pass set
// for a city-builder-scale meadow sized for a toddler, about 50 animals and 300 plants live on screen at once, or its 2x
// headroom. Never her play: she never places an animal, and this places them all at once, to measure the frame rate.
export interface Crowd {
  readonly animals: number;
  readonly plants: number;
}

export const TARGET: Crowd = { animals: 50, plants: 300 };
export const HEADROOM: Crowd = { animals: 100, plants: 600 };

// The crowd a page's query asks for, or undefined for the game as she plays it.
export function readCrowd(query: URLSearchParams): Crowd | undefined {
  if (!query.has("crowd")) return undefined;
  const [animals, plants] = (query.get("crowd") ?? "").split(":").map(Number);
  if (!(animals! >= 0 && plants! >= 0)) return TARGET;
  return { animals: Math.floor(animals!), plants: Math.floor(plants!) };
}

// How far from the glade's middle the crowd stands, in cells: inside its forest edge and all of it on a 1280x800 screen.
const ROUND = 4.6;
const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));

// A forest from the seed holding the crowd: its plants all wild flowers in bloom (none in her dug soil), spread evenly over the glade's round middle (a
// sunflower's spiral), and its animals half bees and half rabbits among them, already at work. The pools are sized to
// the crowd, so no more come and the blooms' seed never spreads past it.
// Foxes stand by it if asked: that many families, each a mother and her cubs out before their den; and as many lilies, frogs
// and fish as a swamp ever has, and its heron. The rabbits mind her as in the game, told where she is.
export function crowdForest(seed: number, crowd: Crowd, foxes = 0, swamp = false, her?: ForestSizes["her"]): Forest {
  const bees = Math.ceil(crowd.animals / 2);
  const rabbits = crowd.animals - bees;
  const forest = createForest(seed, { maxFlowers: crowd.plants, bees, rabbits, foxes: false, herons: false, her });
  const { meadow } = forest;
  const middle = (meadow.glade.min + meadow.glade.max) / 2;
  const spiral = (k: number, n: number, turn: number): [number, number] => {
    const r = ROUND * Math.sqrt((k + 0.5) / n);
    const a = k * GOLDEN_TURN + turn;
    return [middle + r * Math.cos(a), middle + r * Math.sin(a)];
  };
  for (let k = 0; k < crowd.plants; k += 1) {
    const flower = meadow.crowdIn(...spiral(k, crowd.plants, 0), FLOWER);
    meadow.flowerGrowth[flower] = 1;
  }
  for (let k = 0; k < crowd.animals; k += 1) {
    const at = spiral(k, crowd.animals, 1);
    if (k % 2 === 0) forest.bees.crowdIn(...at);
    else forest.rabbits.crowdIn(...at);
  }
  for (let k = 0; k < foxes; k += 1) forest.foxes.crowdIn(middle - 6 + (k % 2) * 7, middle - 6 + Math.floor(k / 2) * 7);
  if (swamp) {
    for (let k = 0; k < LILIES_MOST; k += 1) meadow.floatIn(...spiral(k, LILIES_MOST, 2));
    for (let k = 0; k < FROGS_MOST; k += 1) forest.frogs.crowdIn(...spiral(k, FROGS_MOST, 3));
    for (let k = 0; k < FISH_MOST; k += 1) forest.fish.crowdIn(...spiral(k, FISH_MOST, 4), true);
    forest.herons.crowdIn(middle + 2, middle - 2);
  }
  forest.health.read(meadow, forest.bees, forest.rabbits);
  return forest;
}
