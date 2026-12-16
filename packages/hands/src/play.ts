import type { Meadow } from "@little-forest/meadow/meadow";

import type { Aim } from "./aim.ts";
import type { Spirit } from "./spirit.ts";
import type { Tool } from "./tray.ts";

// What a tap does: the spirit floats there and acts with the chosen tool. With seed (nothing else chosen), on free
// ground it plants; on something she planted it makes it react (a wiggle), never plants over it. With rain or sun it
// rains or shines on a disc around where it lands, on whatever stands there. No tap of hers removes or replaces
// anything: there is nothing here that can. The system (grazing, drowning, drought) may still harm her plants.

// A seed goes in only where no plant stands this close, in cells.
export const FREE_RADIUS = 0.5;

export interface Play {
  tap(target: Aim, tool?: Tool): void;
}

// react: a plant she tapped with seed; planted: a seed went in; weather: rain or sun fell at (x, y), to be drawn.
export function createPlay(
  meadow: Meadow,
  spirit: Spirit,
  react: (flower: number) => void,
  planted: (flower: number) => void = () => {},
  weather: (tool: Exclude<Tool, "seed">, x: number, y: number) => void = () => {},
): Play {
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
    tap({ x, y, flower }, tool = "seed") {
      if (tool !== "seed") {
        const [atX, atY] = flower >= 0 ? [meadow.flowerX[flower]!, meadow.flowerY[flower]!] : [x, y];
        spirit.goTo(atX, atY, () => {
          if (tool === "rain") meadow.rain(atX, atY);
          else meadow.shine(atX, atY);
          weather(tool, atX, atY);
        });
        return;
      }
      if (flower >= 0) {
        spirit.goTo(meadow.flowerX[flower]!, meadow.flowerY[flower]!, () => react(flower));
        return;
      }
      spirit.goTo(x, y, () => {
        const there = standing(x, y);
        if (there >= 0) return react(there);
        const seed = meadow.plant(x, y);
        if (seed >= 0) planted(seed);
      });
    },
  };
}
