import { PLANT_SPREAD, type Meadow, type PlantKind } from "@little-forest/meadow/meadow";

import type { Aim } from "./aim.ts";
import { PLANT_SECONDS, type Spirit } from "./spirit.ts";

// What a tap on the forest does: the spirit runs there and greens the ground (ADR-0032), and, on free ground, plays its
// planting gesture and plants what the meadow chooses at random, a flower, a shrub or a sapling (ADR-0032 D3); on
// something she planted it makes it react (a wiggle), never plants over it; on a still thing or the water, it plants on
// the nearest free ground beside it. After the water control, her next tap has the spirit make water there instead: a
// pond, or a river from water she made nearby (water.ts), never over anything she planted; then it steps out of the
// water onto the nearest free bank rather than stand in it. The tap after plants again.
// Rain and sun are not the spirit's: they are the whole forest's weather, from the weather controls. No tap of hers
// removes or replaces anything: there is nothing here that can. The system (grazing, drowning, drought) may still harm
// her plants.

// A seed goes in only where no plant stands this close, in cells, nor inside a shrub's or tree's spread.
export const FREE_RADIUS = 0.5;
// How wide the spirit's feet are, for where it stands on a bank: clear of the water and of whatever stands there.
export const BANK_RADIUS = 0.3;

export interface Play {
  tap(target: Aim): void;
  // Readies her next tap to make water; true until that tap.
  water(): void;
  readonly armed: boolean;
}

// react: a plant she tapped; planted: a seed went in; made: water was made at (x, y).
export function createPlay(
  meadow: Meadow,
  spirit: Spirit,
  react: (flower: number) => void,
  planted: (flower: number) => void = () => {},
  made: (kind: "pond" | "river", x: number, y: number) => void = () => {},
): Play {
  let armed = false;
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

  return {
    get armed() {
      return armed;
    },
    water() {
      armed = true;
    },
    tap({ x, y, flower }) {
      if (armed) {
        armed = false;
        spirit.goTo(x, y, () => {
          const kind = meadow.makeWater(x, y);
          if (kind !== undefined) made(kind, x, y);
          const shore = meadow.nearestWater(x, y);
          const bank = shore !== undefined && shore.distance < BANK_RADIUS ? meadow.room(x, y, BANK_RADIUS) : undefined;
          if (bank !== undefined) spirit.goTo(bank.x, bank.y, () => {});
        });
        return;
      }
      if (flower >= 0) {
        spirit.goTo(meadow.flowerX[flower]!, meadow.flowerY[flower]!, () => {
          meadow.green(meadow.flowerX[flower]!, meadow.flowerY[flower]!);
          react(flower);
        });
        return;
      }
      // On free ground the spirit plants where she tapped; where her tap lands on something (a rock, a log, the water,
      // the footprint another plant will grow to fill) it makes for the nearest free ground the plant needs.
      const on = standing(x, y) >= 0;
      const spot = on ? { x, y } : (meadow.room(x, y, PLANT_SPREAD[meadow.nextKind]) ?? { x, y });
      spirit.goTo(
        spot.x,
        spot.y,
        () => {
          meadow.green(spot.x, spot.y);
          const there = standing(spot.x, spot.y);
          if (there >= 0) return react(there);
          const seed = meadow.plant(spot.x, spot.y);
          if (seed >= 0) planted(seed);
        },
        on ? 0 : PLANT_SECONDS,
      );
    },
  };
}
