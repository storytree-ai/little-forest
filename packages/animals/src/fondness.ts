import { TICK_SECONDS } from "@little-forest/meadow/clock";

// How fond of her a kind of animal has grown (ADR-0052 D1, D2; Mick, voice.note_08d0ed91acdf: "if she's idling enough around the
// rabbits, she builds a relationship with the rabbits slowly"). One number for the whole kind, held by no one animal, and never
// shown, counted or scored: only how they behave tells it. It is the seconds she has idled with one of them near, what she does
// of herself, strolling, dancing and playing, among it. While taps have her exploring it stands still, and it never falls.

// Where she is, in meadow cells. Left alone and about her own work (hands' work.ts), her moving about is company to them as her
// standing still is, so their fondness grows on (ADR-0051 D1); and the rabbit she runs after in play, by its id, runs from her
// however fond they are of her.
export interface Her {
  readonly x: number;
  readonly y: number;
  readonly works?: boolean;
  readonly plays?: number;
}

// She idles once this long has gone by, in seconds, since a tap last had her walking: a child who taps on and on never gets there.
export const IDLES_AFTER = 8;
// She is walking, not still, at this many cells a second or more.
const WALKING = 0.3;

export interface Fondness {
  readonly seconds: number;
  // Once a tick: where she is, undefined while they may not mind her; and whether one of them is near her, asked only as she idles.
  tick(she: Her | undefined, near: () => boolean): void;
  // A forest started over; with this much, for tests and picture checks only.
  startOver(from?: number): void;
}

// Whether she walked, from one tick to the next.
export function walks(was: Her, is: Her): boolean {
  return Math.hypot(is.x - was.x, is.y - was.y) >= WALKING * TICK_SECONDS;
}

// The last of a kind's steps, in their order, that this much fondness has reached.
export function stepAt<Step extends { readonly from: number }>(steps: readonly Step[], seconds: number): Step {
  return steps.findLast(({ from }) => seconds >= from)!;
}

// most: where it stops growing, in seconds; from: what it starts with, for tests only.
export function createFondness(most: number, from = 0): Fondness {
  let seconds = from;
  let last: Her | undefined;
  let idled = 0;
  return {
    get seconds() {
      return seconds;
    },
    tick(she, near) {
      // As a stroll of hers ends she has still moved, though she is about it no more.
      const called = she !== undefined && last !== undefined && she.works !== true && last.works !== true && walks(last, she);
      idled = she === undefined || called ? 0 : idled + TICK_SECONDS;
      last = she === undefined ? undefined : { ...she };
      if (idled >= IDLES_AFTER && seconds < most && near()) seconds = Math.min(most, seconds + TICK_SECONDS);
    },
    startOver(at = 0) {
      [seconds, idled, last] = [at, 0, undefined];
    },
  };
}
