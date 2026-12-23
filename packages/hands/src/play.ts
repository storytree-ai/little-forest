import type { Meadow } from "@little-forest/meadow/meadow";
import { waterDistance } from "@little-forest/meadow/water";

import type { Aim } from "./aim.ts";
import { PLANT_SECONDS, type Spirit } from "./spirit.ts";
import type { Action } from "./tray.ts";

// What a tap on the forest does is the action she has chosen on the right-hand panel (ADR-0038 D2), walk at the start,
// and it stays chosen tap after tap until she picks another.
// - Walk: the spirit runs there and does nothing else, no seed, no greening, no water; on a plant it makes it react
//   (a wiggle); on the water it stops on the nearest free bank rather than stand in it.
// - Green: the spirit runs there, plays its planting gesture and greens the ground (ADR-0038 D3): grass, and no plant;
//   on a plant it greens round it and makes it react.
// - Dig: the spirit runs there, plays its planting gesture as a dig and lowers the land round that cell
//   (ADR-0040 D1; terrain.ts): a wide, soft patch, lower tap after tap, that water runs into; never at a plant or a
//   still thing; on a plant it makes it react and lowers nothing. Then it steps back out of the low ground onto free
//   ground on the side it came from, clear of the water that runs into its middle.
// - Raise: the same, but it raises the land there, as wide and as soft: a round hill, higher tap after tap.
// No tap plants anything (ADR-0039): flowers open by themselves where her green grows lush, and long grass, shrubs and
// trees come up there by themselves too (meadow.ts). Rain and sun are not the spirit's: they are the whole forest's
// weather, from the weather controls. No tap of hers removes or replaces anything: there is nothing here that can. The
// system (grazing, drowning, drought) may still harm the plants.

// How wide the spirit's feet are, for where it stands on a bank: clear of the water and of whatever stands there.
export const BANK_RADIUS = 0.3;
// How far from the middle of the cell it lowered the spirit steps back to, in cells: near the edge of the low ground.
export const STEP_OUT = 2;

export interface Play {
  tap(target: Aim): void;
  // Chooses what her taps do from now on.
  choose(action: Action): void;
  readonly action: Action;
}

// react: a plant she tapped; greened: she greened; dug: the land was dug or raised at (x, y).
export function createPlay(
  meadow: Meadow,
  spirit: Spirit,
  react: (flower: number) => void,
  greened: () => void = () => {},
  dug: (x: number, y: number) => void = () => {},
): Play {
  let action: Action = "walk";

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
            greened();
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
            greened();
          },
          PLANT_SECONDS,
        );
        return;
      }
      spirit.goTo(x, y, () => ashore(x, y));
    },
  };
}
