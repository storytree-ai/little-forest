// The meadow's fixed-step clock ("Fix Your Timestep"): real time goes into an accumulator, the meadow ticks a whole
// number of fixed steps, and what is left over is the fraction between ticks that drawing interpolates by. Never
// timers: a hidden page throttles them, and a tick rate that follows the frame rate would make the forest grow faster
// on a faster screen.
export const TICK_HZ = 10;
export const TICK_SECONDS = 1 / TICK_HZ;

// The most a single frame may advance the meadow. A stalled or resumed page moves on a few ticks at most, never
// catches up on everything it missed.
export const MAX_CATCH_UP_TICKS = 3;

export interface Clock {
  // Advances by a frame's elapsed seconds and returns the fraction of a tick since the last one, in [0, 1).
  advance(seconds: number): number;
}

export function createClock(tick: () => void): Clock {
  let carried = 0;
  return {
    advance(seconds) {
      if (!(seconds > 0)) return carried / TICK_SECONDS;
      carried += Math.min(seconds, MAX_CATCH_UP_TICKS * TICK_SECONDS);
      // A tiny tolerance so frames that add up to a whole tick in floating point do tick.
      while (carried >= TICK_SECONDS - 1e-9) {
        tick();
        carried = Math.max(0, carried - TICK_SECONDS);
      }
      return carried / TICK_SECONDS;
    },
  };
}
