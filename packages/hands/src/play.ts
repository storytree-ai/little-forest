import type { Meadow } from "@little-forest/meadow/meadow";

import type { Aim } from "./aim.ts";
import { REWARD_AFTER, REWARD_FOR } from "./idles.ts";
import { BEATS, type Spirit } from "./spirit.ts";

// What her hands do: a tap on the forest walks the spirit there, and that is all a tap does (ADR-0046 D4; Mick,
// voice.note_38122e9c096f: "take away greening, instead where ever she walks and stays still gets seeded and greens to the
// first stage"). On the water it stops on the nearest free bank rather than stand in it, one she can reach the water from if it can.
// A tap is a nudge (ADR-0051 D2): she shows at once that she has noticed it (look-and-sound's forest-spirit.ts), whatever she is at,
// and sets off a moment later, in her own time: out of a dance once the skip she is in is done. The latest tap wins, and one that
// comes while she is on her way turns her there at once.
// Where she stops she simply stands (ADR-0055; Mick, voice.note_f9318af447db: "the fact that she spins as soon as you move
// her is annoying, she should be idle and the after a pause if she's still idle she dances"). First comes something small to watch
// there, the reward for leaving her be (idles.ts; ADR-0057 D5). Still there after it, she
// dances her greening dance and the ground greens to a first stage, spreading outward from her, wider the longer she stays,
// up to a limit (meadow.ts, which also says whether it lasts once she leaves). Walking through, or stopping for less than
// that pause, greens nothing: the green at her feet as she walks is only drawn (look-and-sound's foot-green.ts).
// A plant is never in the way (ADR-0043 D5): on one, her tap does just what it does on bare ground, and nothing to the plant
// (ADR-0057 D4; Mick, voice.note_3788ab899509: "it just became annoying when you tap the flowers, and the flowers would just like bubble").
// The weather is one switch, over the whole map (ADR-0051 D9): its three pictures cycle through held rain, held sun and
// natural weather. The sky changes at once, wherever she is and whatever she is doing. As it turns to rain the spirit
// dances for it where it stands, if it is doing nothing else: the sky never waits for the dance, nor does the switch call
// her away from where she was sent.
// No tap plants anything (ADR-0039): flowers open by themselves where the green grows lush, and long grass, shrubs and
// trees come up there by themselves too (meadow.ts). No tap of hers removes or replaces anything: there is nothing here
// that can. The system (grazing, drowning, drought) may still harm the plants.

// How wide the spirit's feet are, for where it stands on a bank: clear of the water and of whatever stands there.
export const BANK_RADIUS = 0.3;
// How much further along the bank, in cells, she will go to have the water in her fingers' reach, looked for this finely.
const ALONG_BANK = 1.5;
const BANK_STEP = 0.25;
// How long she stands still before she dances, in seconds: till her reward has been seen whole, so never her dance first, and long
// enough that a run of taps never sets her dancing (ADR-0055 D2).
export const SETTLE_SECONDS = REWARD_AFTER + REWARD_FOR;
// How long she takes to notice a tap, in seconds, before she sets off for it.
export const NOTICES = 0.6;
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
  // The tap she is just noticing: where it was, and how far through noticing it she is, 0 to 1; undefined once she has.
  readonly noticed: { readonly x: number; readonly y: number; readonly through: number } | undefined;
  // Whether a tap has her: from the tap till she has come to where it was.
  readonly called: boolean;
  // An event begins (events.ts): what she was doing ends, a tap she has yet to set off for with it, and after it she greens where it left her.
  pause(): void;
  // Forgets where she stood: a forest started over.
  startOver(): void;
}

// greened: the ground has greened a little more under her; reaches: whether, standing at (x, y), she can reach water.
export function createPlay(
  meadow: Meadow,
  spirit: Spirit,
  greened: () => void = () => {},
  reaches: (x: number, y: number) => boolean = () => true,
): Play {
  // How long she has stood still since she last walked, in seconds, undefined before she has walked at all; and how long
  // she has been greening there, undefined till she is.
  let stood: number | undefined;
  let greening: number | undefined;

  let notice: { x: number; y: number; seconds: number } | undefined;
  // The tap she has yet to set off for, how long she has known of it, and how far through her dance she goes first.
  let nudge: { target: Aim; waited: number; till: number } | undefined;
  let called = false;

  // Off to where she tapped.
  function answer({ x: tapX, y: tapY }: Aim): void {
    nudge = undefined;
    const [x, y] = [within(tapX), within(tapY)];
    spirit.goTo(x, y, () => {
      called = false;
      ashore(x, y);
    });
  }

  function forget(): void {
    notice = nudge = undefined;
    called = false;
  }

  // Standing at (x, y) in the water, the spirit steps out onto the nearest free bank.
  function ashore(x: number, y: number): void {
    const shore = meadow.nearestWater(x, y);
    const bank = shore !== undefined && shore.distance < BANK_RADIUS ? bankBy(x, y) : undefined;
    if (bank !== undefined) spirit.goTo(bank.x, bank.y, () => {});
  }

  function bankBy(x: number, y: number): { x: number; y: number } | undefined {
    const nearest = meadow.room(x, y, BANK_RADIUS);
    if (nearest === undefined || reaches(nearest.x, nearest.y)) return nearest;
    for (let away = BANK_STEP; away <= ALONG_BANK; away += BANK_STEP) {
      const round = Math.ceil((2 * Math.PI * away) / BANK_STEP);
      for (let k = 0; k < round; k += 1) {
        const turn = (k / round) * 2 * Math.PI;
        const [bx, by] = [within(nearest.x + Math.cos(turn) * away), within(nearest.y + Math.sin(turn) * away)];
        if (!reaches(bx, by)) continue;
        const free = meadow.room(bx, by, BANK_RADIUS);
        if (free?.x === bx && free.y === by) return free;
      }
    }
    return nearest;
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
    get noticed() {
      return notice === undefined ? undefined : { x: notice.x, y: notice.y, through: notice.seconds / NOTICES };
    },
    get called() {
      return called;
    },
    switchWeather() {
      if (!meadow.weatherHeld) meadow.switchTo("rain");
      else if (meadow.weather === "rain") meadow.switchTo("clear");
      else meadow.releaseWeather();
      const { x, y } = spirit;
      if (meadow.weather === "rain" && meadow.weatherHeld && !spirit.travelling && !called && spirit.dance === undefined) spirit.goTo(x, y, () => ashore(x, y), { dance: "rain" });
    },
    tap(target) {
      called = true;
      notice = { x: within(target.x), y: within(target.y), seconds: notice?.seconds ?? 0 };
      if (spirit.travelling) answer(target);
      else if (nudge !== undefined) nudge.target = target;
      else nudge = { target, waited: 0, till: spirit.dance === undefined ? 0 : (Math.floor(spirit.dancing * BEATS) + 1) / BEATS };
    },
    step(seconds) {
      if (notice !== undefined) {
        notice.seconds += seconds;
        if (notice.seconds >= NOTICES) notice = undefined;
      }
      if (nudge !== undefined) {
        nudge.waited += seconds;
        if (nudge.waited >= NOTICES && (spirit.dance === undefined || spirit.dancing >= nudge.till)) answer(nudge.target);
      }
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
      if (stood < SETTLE_SECONDS || nudge !== undefined) return;
      spirit.goTo(x, y, () => ashore(x, y), {
        dance: "green",
        beat(k) {
          if (k === GREEN_BEAT) greening = 0;
        },
      });
    },
    pause() {
      leave();
      forget();
      stood = 0;
    },
    startOver() {
      leave();
      forget();
      stood = undefined;
    },
  };
}
