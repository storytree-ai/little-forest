import type { Meadow } from "@little-forest/meadow/meadow";

import type { Aim } from "./aim.ts";
import type { Spirit } from "./spirit.ts";
import type { Action } from "./tray.ts";

// What a tap on the forest does is the action she has chosen on the right-hand panel (ADR-0038 D2), walk at the start,
// and it stays chosen tap after tap until she picks another.
// - Walk: the spirit runs there and does nothing else, no seed, no greening, no water; on the water it stops on the
//   nearest free bank rather than stand in it.
// - Green: the spirit runs there, dances its greening dance and greens the ground (ADR-0038 D3): grass, and no plant.
// A plant is never in the way (ADR-0043 D5): on one, her tap does just what it does on bare ground, where she tapped,
// and the plant reacts as well (a wiggle).
// Rain is a dance too (ADR-0040 D2), from its own control: the spirit dances it where it stands, stopping there if it
// was on its way somewhere, and it rains near there. While it is dancing it, another tap on the control changes nothing,
// so mashing never keeps the rain from coming.
// No tap plants anything (ADR-0039): flowers open by themselves where her green grows lush, and long grass, shrubs and
// trees come up there by themselves too (meadow.ts). No tap of hers removes or replaces anything: there is nothing here that can. The
// system (grazing, drowning, drought) may still harm the plants.

// How wide the spirit's feet are, for where it stands on a bank: clear of the water and of whatever stands there.
export const BANK_RADIUS = 0.3;
// The beat of the dance the ground greens on, and the one the rain comes on: early enough to be seen to come of it.
const GREEN_BEAT = 1;
const RAIN_BEAT = 1;

export interface Play {
  tap(target: Aim): void;
  // Chooses what her taps do from now on.
  choose(action: Action): void;
  // Her rain dance, where the spirit is.
  rain(): void;
  readonly action: Action;
}

// react: a plant she tapped; greened: she greened.
export function createPlay(
  meadow: Meadow,
  spirit: Spirit,
  react: (flower: number) => void,
  greened: () => void = () => {},
): Play {
  let action: Action = "walk";

  // The spirit runs to (x, y) and dances its greening dance there, greening it and doing whatever else goes with that.
  function greenAt(x: number, y: number, also: () => void): void {
    spirit.goTo(x, y, () => {}, {
      dance: "green",
      beat(k) {
        if (k !== GREEN_BEAT) return;
        meadow.green(x, y);
        greened();
        also();
      },
    });
  }

  // Standing at (x, y) in the water, the spirit steps out onto the nearest free bank.
  function ashore(x: number, y: number): void {
    const shore = meadow.nearestWater(x, y);
    const bank = shore !== undefined && shore.distance < BANK_RADIUS ? meadow.room(x, y, BANK_RADIUS) : undefined;
    if (bank !== undefined) spirit.goTo(bank.x, bank.y, () => {});
  }

  // As near a tap as she can walk: on a bigger map, short of its edge (ADR-0040 D5).
  const { min, max } = meadow.reach;
  const within = (at: number): number => Math.min(max, Math.max(min, at));

  return {
    get action() {
      return action;
    },
    choose(chosen) {
      action = chosen;
    },
    rain() {
      if (spirit.dance === "rain") return;
      const { x, y } = spirit;
      spirit.goTo(x, y, () => ashore(x, y), { dance: "rain", beat: (k) => k === RAIN_BEAT && meadow.rainNear(x, y) });
    },
    tap({ x: tapX, y: tapY, flower }) {
      const [x, y] = [within(tapX), within(tapY)];
      const reacts = (): void => {
        if (flower >= 0) react(flower);
      };
      if (action === "green") {
        // She greens where she tapped, standing clear of the water and the still things there, among the plants if need be.
        const spot = meadow.room(x, y, BANK_RADIUS, false) ?? { x, y };
        greenAt(spot.x, spot.y, reacts);
        return;
      }
      spirit.goTo(x, y, () => {
        reacts();
        ashore(x, y);
      });
    },
  };
}
