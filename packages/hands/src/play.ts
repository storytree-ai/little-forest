import type { Meadow } from "@little-forest/meadow/meadow";

import type { Aim } from "./aim.ts";
import type { Spirit } from "./spirit.ts";

// What a tap on the forest does: the spirit runs there and greens the ground (ADR-0032), and, on free ground, plants;
// on something she planted it makes it react (a wiggle), never plants over it. After the water control, her next tap
// has the spirit make water there instead: a pond, or a river from water she made nearby (water.ts), never over
// anything she planted; the tap after plants again. Rain and sun are not the spirit's: they are the whole forest's weather,
// from the weather controls. No tap of hers removes or replaces anything: there is nothing here that can. The system
// (grazing, drowning, drought) may still harm her plants.

// A seed goes in only where no plant stands this close, in cells.
export const FREE_RADIUS = 0.5;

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
  // The plant standing nearest (x, y) within the free radius, or -1.
  function standing(x: number, y: number): number {
    let nearest = -1;
    let reach = FREE_RADIUS * FREE_RADIUS;
    meadow.flowersNear(x, y, FREE_RADIUS, (flower) => {
      const off = (meadow.flowerX[flower]! - x) ** 2 + (meadow.flowerY[flower]! - y) ** 2;
      if (off <= reach) {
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
      spirit.goTo(x, y, () => {
        meadow.green(x, y);
        const there = standing(x, y);
        if (there >= 0) return react(there);
        const seed = meadow.plant(x, y);
        if (seed >= 0) planted(seed);
      });
    },
  };
}
