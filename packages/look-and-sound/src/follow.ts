import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

// Where the camera looks as she walks the bigger map (ADR-0040 D5; Mick, voice.note_8dcf10197daa: "maybe the camera locks to
// her character"): at her, a moment behind, setting off and drawing up as gently as she does (a critically damped
// spring; Lowe, "Critically Damped Ease-In/Ease-Out Smoothing", Game Programming Gems 4), and coming to rest exactly on
// her. She never moves it herself; an event (hands' events.ts) moves it to what it shows, and
// back to her. It looks no nearer the map's edge than half of what lives round her, so that edge is never seen; over a map no bigger than that it stays at its middle. In meadow cells and seconds.

// About how far behind her it runs, in seconds; and how near, in cells, is there.
const BEHIND_SECONDS = 0.35;
const THERE = 0.002;
// A longer frame than this is taken in steps, so a stall never throws it past her.
const STEP_MOST = 1 / 30;

export interface Follow {
  readonly x: number;
  readonly y: number;
  // Moves on by this many seconds toward her at (x, y), or what an event shows, `behind` seconds behind: longer for the slow
  // move that opens and closes an event (hands' events.ts).
  step(seconds: number, x: number, y: number, behind?: number): void;
  // Looks at (x, y) at once: a forest started over.
  jump(x: number, y: number): void;
}

export function createFollow(size: number): Follow {
  const [min, max] = [MEADOW_SIZE / 2, Math.max(MEADOW_SIZE / 2, size - MEADOW_SIZE / 2)];
  const keep = (at: number): number => Math.min(max, Math.max(min, at));
  const at = [keep(size / 2), keep(size / 2)] as [number, number];
  const speed = [0, 0];

  function ease(axis: 0 | 1, to: number, seconds: number, behind: number): void {
    const pull = 2 / behind;
    const off = at[axis] - to;
    const carried = (speed[axis]! + pull * off) * seconds;
    const fade = Math.exp(-pull * seconds);
    speed[axis] = (speed[axis]! - pull * carried) * fade;
    at[axis] = to + (off + carried) * fade;
    if (Math.abs(at[axis] - to) < THERE && Math.abs(speed[axis]!) < THERE * pull) [at[axis], speed[axis]] = [to, 0];
  }

  return {
    get x() {
      return at[0];
    },
    get y() {
      return at[1];
    },
    step(seconds, x, y, behind = BEHIND_SECONDS) {
      for (let left = seconds; left > 0; left -= STEP_MOST) {
        ease(0, keep(x), Math.min(left, STEP_MOST), behind);
        ease(1, keep(y), Math.min(left, STEP_MOST), behind);
      }
    },
    jump(x, y) {
      [at[0], at[1], speed[0], speed[1]] = [keep(x), keep(y), 0, 0];
    },
  };
}
