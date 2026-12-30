import type { Meadow } from "@little-forest/meadow/meadow";

import type { Aim } from "./aim.ts";
import type { Spirit } from "./spirit.ts";

// What her hands do: a tap on the forest walks the spirit there, and that is all a tap does (ADR-0046 D4; Mick,
// voice.note_38122e9c096f: "take away greening, instead where ever she walks and stays still gets seeded and greens to the
// first stage"). On the water it stops on the nearest free bank rather than stand in it.
// Where she stops she simply stands (ADR-0055; Mick, voice.note_f9318af447db: "the fact that she spins as soon as you move
// her is annoying, she should be idle and the after a pause if she's still idle she dances"). Still there after a pause, she
// dances her greening dance and the ground greens to a first stage, spreading outward from her, wider the longer she stays,
// up to a limit (meadow.ts, which also says whether it lasts once she leaves). Walking through, or stopping for less than
// that pause, greens nothing: the green at her feet as she walks is only drawn (look-and-sound's foot-green.ts).
// A plant is never in the way (ADR-0043 D5): on one, her tap does just what it does on bare ground, where she tapped,
// and the plant reacts as well (a wiggle).
// The weather is one switch, over the whole map (ADR-0051 D9): its three pictures cycle through held rain, held sun and
// natural weather. The sky changes at once, wherever she is and whatever she is doing. As it turns to rain the spirit
// dances for it where it stands, if it is doing nothing else: the sky never waits for the dance, nor does the switch call
// her away from where she was sent.
// No tap plants anything (ADR-0039): flowers open by themselves where the green grows lush, and long grass, shrubs and
// trees come up there by themselves too (meadow.ts). No tap of hers removes or replaces anything: there is nothing here
// that can. The system (grazing, drowning, drought) may still harm the plants.

// How wide the spirit's feet are, for where it stands on a bank: clear of the water and of whatever stands there.
export const BANK_RADIUS = 0.3;
// How long she stands still before she dances, in seconds: long enough that a run of taps never sets her dancing. A number
// to tune by watching (ADR-0055 D2).
export const SETTLE_SECONDS = 4;
// The beat of the dance the ground begins to green on: early enough to be seen to come of it.
const GREEN_BEAT = 1;

export interface Play {
  tap(target: Aim): void;
  // Cycles the one weather picture: hold rain, hold sun, then let natural weather come and go.
  switchWeather(): void;
  // Moves on what comes of her standing still, each frame, after the spirit's own step.
  step(seconds: number): void;
  // How long she has been greening where she stands, in seconds; undefined while she is not.
  readonly greening: number | undefined;
  // An event begins (events.ts): what she was doing ends, and after it she greens where it left her.
  pause(): void;
  // Forgets where she stood: a forest started over.
  startOver(): void;
}

// react: a plant she tapped; greened: the ground has greened a little more under her.
export function createPlay(
  meadow: Meadow,
  spirit: Spirit,
  react: (flower: number) => void,
  greened: () => void = () => {},
): Play {
  // How long she has stood still since she last walked, in seconds, undefined before she has walked at all; and how long
  // she has been greening there, undefined till she is.
  let stood: number | undefined;
  let greening: number | undefined;

  // Standing at (x, y) in the water, the spirit steps out onto the nearest free bank.
  function ashore(x: number, y: number): void {
    const shore = meadow.nearestWater(x, y);
    const bank = shore !== undefined && shore.distance < BANK_RADIUS ? meadow.room(x, y, BANK_RADIUS) : undefined;
    if (bank !== undefined) spirit.goTo(bank.x, bank.y, () => {});
  }

  function leave(): void {
    if (greening !== undefined) meadow.leave();
    greening = undefined;
  }

  // As near a tap as she can walk: on a bigger map, short of its edge (ADR-0040 D5).
  const { min, max } = meadow.reach;
  const within = (at: number): number => Math.min(max, Math.max(min, at));

  return {
    get greening() {
      return greening;
    },
    switchWeather() {
      if (!meadow.weatherHeld) meadow.switchTo("rain");
      else if (meadow.weather === "rain") meadow.switchTo("clear");
      else meadow.releaseWeather();
      const { x, y } = spirit;
      if (meadow.weather === "rain" && meadow.weatherHeld && !spirit.travelling && spirit.dance === undefined) spirit.goTo(x, y, () => ashore(x, y), { dance: "rain" });
    },
    tap({ x: tapX, y: tapY, flower }) {
      const [x, y] = [within(tapX), within(tapY)];
      spirit.goTo(x, y, () => {
        if (flower >= 0) react(flower);
        ashore(x, y);
      });
    },
    step(seconds) {
      if (spirit.travelling) {
        leave();
        stood = 0;
        return;
      }
      if (stood === undefined) return;
      const { x, y } = spirit;
      if (greening !== undefined) {
        greening += seconds;
        meadow.stay(x, y, greening);
        return greened();
      }
      // The pause is counted afresh after a dance for the rain.
      if (spirit.dance !== undefined) {
        stood = 0;
        return;
      }
      stood += seconds;
      if (stood < SETTLE_SECONDS) return;
      spirit.goTo(x, y, () => ashore(x, y), {
        dance: "green",
        beat(k) {
          if (k === GREEN_BEAT) greening = 0;
        },
      });
    },
    pause() {
      leave();
      stood = 0;
    },
    startOver() {
      leave();
      stood = undefined;
    },
  };
}
