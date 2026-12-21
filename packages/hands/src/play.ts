import { FLOWER, GREEN_GROUND, PLANT_SPREAD, type Meadow, type PlantKind } from "@little-forest/meadow/meadow";
import { waterDistance } from "@little-forest/meadow/water";

import type { Aim } from "./aim.ts";
import { PLANT_SECONDS, type Spirit } from "./spirit.ts";
import type { Action } from "./tray.ts";

// What a tap on the forest does is the action she has chosen on the right-hand panel (ADR-0038 D2), walk at the start,
// and it stays chosen tap after tap until she picks another.
// - Walk: the spirit runs there and does nothing else, no seed, no greening, no water; on something she planted it
//   makes it react (a wiggle); on the water it stops on the nearest free bank rather than stand in it.
// - Green: the spirit runs there, plays its planting gesture and greens the ground (ADR-0038 D3): grass, and no plant;
//   on something she planted it greens round it and makes it react.
// - Flowers: on green ground, the spirit runs there, plays its planting gesture and plants a flower (ADR-0038 D3); on
//   something she planted it makes it react, never plants over it; on a still thing or the water, it plants on the
//   nearest free ground beside it. On dirt it only walks there: no flower, nothing wrong. No tap plants a shrub or a
//   tree: lush green grows those by itself.
// - Dig: the spirit runs there, plays its planting gesture as a dig and lowers the land at that cell (ADR-0038 D5,
//   ADR-0039; terrain.ts): a small hole, deeper tap after tap, that water runs into; never under anything she planted
//   or a still thing; on something she planted it makes it react and digs nothing. Then it steps back out of the hole
//   onto free ground on the side it came from, so it never stands in the water that runs in.
// - Raise: the same, but it raises the land there (ADR-0039): a round hill, higher tap after tap.
// Rain and sun are not the spirit's: they are the whole forest's weather, from the weather controls. No tap of hers
// removes or replaces anything: there is nothing here that can. The system (grazing, drowning, drought) may still harm
// her plants.

// A seed goes in only where no plant stands this close, in cells, nor inside a shrub's or tree's spread.
export const FREE_RADIUS = 0.5;
// How wide the spirit's feet are, for where it stands on a bank: clear of the water and of whatever stands there.
export const BANK_RADIUS = 0.3;
// How far from the middle of the cell it dug the spirit steps back to, in cells.
export const STEP_OUT = 1;

export interface Play {
  tap(target: Aim): void;
  // Chooses what her taps do from now on.
  choose(action: Action): void;
  readonly action: Action;
}

// react: a plant she tapped; planted: a flower went in (its index), or -1 where she greened; dug: the land was dug or
// raised at (x, y).
export function createPlay(
  meadow: Meadow,
  spirit: Spirit,
  react: (flower: number) => void,
  planted: (flower: number) => void = () => {},
  dug: (x: number, y: number) => void = () => {},
): Play {
  let action: Action = "walk";
  // The plant standing nearest (x, y) within the free radius or its own spread as far as it has grown, or -1.
  function standing(x: number, y: number): number {
    let nearest = -1;
    let reach = Infinity;
    meadow.flowersNear(x, y, Math.max(FREE_RADIUS, ...PLANT_SPREAD), (flower) => {
      const off = Math.hypot(meadow.flowerX[flower]! - x, meadow.flowerY[flower]! - y);
      const spread = Math.max(FREE_RADIUS, PLANT_SPREAD[meadow.flowerKind[flower] as PlantKind] * meadow.flowerGrowth[flower]!);
      if (off <= spread && off < reach) {
        reach = off;
        nearest = flower;
      }
    });
    return nearest;
  }

  // Whether the ground at (x, y) is green: where a flower goes in.
  function green(x: number, y: number): boolean {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    return i >= 0 && j >= 0 && i < meadow.size && j < meadow.size && meadow.ground[j * meadow.size + i]! >= GREEN_GROUND;
  }

  // Having dug at the cell at (x, y), the spirit steps back out of it onto free ground STEP_OUT from its middle, as near
  // the side it came from, (fromX, fromY), as it can.
  function stepOut(x: number, y: number, fromX: number, fromY: number): void {
    const [cx, cy] = [Math.floor(x) + 0.5, Math.floor(y) + 0.5];
    const back = Math.atan2(fromY - cy, fromX - cx);
    for (let k = 0; k < 12; k += 1) {
      const turn = back + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
      const [px, py] = [cx + Math.cos(turn) * STEP_OUT, cy + Math.sin(turn) * STEP_OUT];
      if (meadow.fits(px, py, BANK_RADIUS)) return spirit.goTo(px, py, () => {});
    }
  }

  // Standing at (x, y) in the water, the spirit steps out onto the nearest free bank.
  function ashore(x: number, y: number): void {
    const shore = meadow.nearestWater(x, y);
    const bank = shore !== undefined && shore.distance < BANK_RADIUS ? meadow.room(x, y, BANK_RADIUS) : undefined;
    if (bank !== undefined) spirit.goTo(bank.x, bank.y, () => {});
  }

  return {
    get action() {
      return action;
    },
    choose(chosen) {
      action = chosen;
    },
    tap({ x, y, flower }) {
      if (flower < 0 && (action === "dig" || action === "raise")) {
        // In the stream there is nothing to dig or raise: she walks to its bank.
        if (meadow.stream !== undefined && waterDistance([meadow.stream], x, y) <= 0) {
          spirit.goTo(x, y, () => ashore(x, y));
          return;
        }
        const [fromX, fromY] = [spirit.x, spirit.y];
        const digging = action === "dig";
        spirit.goTo(
          x,
          y,
          () => {
            if (!(digging ? meadow.lower(x, y) : meadow.raise(x, y))) return ashore(x, y);
            dug(x, y);
            if (digging) stepOut(x, y, fromX, fromY);
            else ashore(x, y);
          },
          PLANT_SECONDS,
        );
        return;
      }
      if (flower >= 0) {
        spirit.goTo(meadow.flowerX[flower]!, meadow.flowerY[flower]!, () => {
          if (action === "green") {
            meadow.green(meadow.flowerX[flower]!, meadow.flowerY[flower]!);
            planted(-1);
          }
          react(flower);
        });
        return;
      }
      if (action === "green") {
        // She greens where she tapped, standing clear of the water and whatever stands there.
        const spot = meadow.room(x, y, BANK_RADIUS) ?? { x, y };
        spirit.goTo(
          spot.x,
          spot.y,
          () => {
            meadow.green(spot.x, spot.y);
            planted(-1);
          },
          PLANT_SECONDS,
        );
        return;
      }
      if (action === "walk" || !green(x, y)) {
        spirit.goTo(x, y, () => ashore(x, y));
        return;
      }
      // On free green ground the spirit plants where she tapped; where her tap lands on something (a rock, a log, the
      // water, the footprint another plant will grow to fill) it makes for the nearest free ground the flower needs.
      const on = standing(x, y) >= 0;
      const spot = on ? { x, y } : (meadow.room(x, y, PLANT_SPREAD[FLOWER]) ?? { x, y });
      spirit.goTo(
        spot.x,
        spot.y,
        () => {
          const there = standing(spot.x, spot.y);
          if (there >= 0) return react(there);
          const seed = meadow.plantFlower(spot.x, spot.y);
          if (seed >= 0) planted(seed);
        },
        on ? 0 : PLANT_SECONDS,
      );
    },
  };
}
