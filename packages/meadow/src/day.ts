import { TICK_HZ } from "./clock.ts";

// The forest's time of day (ADR-0044, ADR-0048 D1): it goes round slowly, and the night in it is very short (Mick,
// voice.note_3a2a66eb6b7e: "Could we make night cycle really short, I imagine it's quite scary for a child to play a
// character alone in a forest at night"). A forest opens in the morning; its day turns to a long golden dusk, in which
// what lives here goes home; then a moment of full night, dawn, and day again. It is read off the meadow's own ticks, so
// it stops whenever they do (a hidden page, ADR-0022). Night was 10 s and dawn 30 till Mick found the night "felt like waiting" (voice.note_f3dde8704999):
// "For now we can just make the night very short", to be looked at again once more happens in it. To tune it, change these seconds: everything follows them.
export const DAY_SECONDS = 370;
export const DUSK_SECONDS = 190;
export const NIGHT_SECONDS = 4;
export const DAWN_SECONDS = 20;
export const CYCLE_SECONDS = DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS + DAWN_SECONDS;

export type DayPhase = "day" | "dusk" | "night" | "dawn";
const PHASES: ReadonlyArray<readonly [DayPhase, number]> = [
  ["day", DAY_SECONDS],
  ["dusk", DUSK_SECONDS],
  ["night", NIGHT_SECONDS],
  ["dawn", DAWN_SECONDS],
];

export interface TimeOfDay {
  readonly phase: DayPhase;
  // How far through that phase it is, 0 up to 1.
  readonly through: number;
  // Seconds since the morning began.
  readonly seconds: number;
}

// The time of day this many ticks after a forest opened.
export function timeOfDay(ticks: number): TimeOfDay {
  const seconds = (ticks % (CYCLE_SECONDS * TICK_HZ)) / TICK_HZ;
  let from = 0;
  for (const [phase, lasts] of PHASES) {
    if (seconds < from + lasts) return { phase, through: (seconds - from) / lasts, seconds };
    from += lasts;
  }
  throw new RangeError(`no time of day at ${ticks} ticks`);
}
