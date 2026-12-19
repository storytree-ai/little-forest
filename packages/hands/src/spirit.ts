// The forest spirit, a little shadow-girl: she never steers it. It runs along the ground, easing in and out, to where
// she tapped and acts there on arrival (its run cycle is drawn by look-and-sound's forest-spirit); sent to plant, it
// first plays its planting gesture there (ADR-0032 D3), and the seed goes in as it ends. A tap while it travels or
// plants turns it from where it is toward the new spot, and only the newest tap acts, so mashing never queues a crowd
// of actions. In meadow cells, in seconds of real time (it moves
// every frame, between the meadow's ticks).

// A trip takes a moment plus a little more the further it goes, never long.
const TRIP_BASE = 0.5;
const TRIP_PER_CELL = 0.12;
const TRIP_LONGEST = 1.8;
// How long its planting gesture takes, in seconds: a moment she sees, never a wait.
export const PLANT_SECONDS = 0.9;

export interface Spirit {
  readonly x: number;
  readonly y: number;
  readonly travelling: boolean;
  // How far through its planting gesture it is, 0 to 1, or -1 when it is not planting.
  readonly planting: number;
  // Runs to (x, y), plays a gesture there this many seconds long (none by default), and calls arrive as it ends,
  // dropping whatever it was on its way to do.
  goTo(x: number, y: number, arrive: () => void, gesture?: number): void;
  step(seconds: number): void;
}

export function createSpirit(x: number, y: number): Spirit {
  const at = { x, y };
  let trip: { fromX: number; fromY: number; toX: number; toY: number; seconds: number; done: number; arrive: () => void; gesture: number } | undefined;
  let gesture: { seconds: number; done: number; arrive: () => void } | undefined;

  return {
    get x() {
      return at.x;
    },
    get y() {
      return at.y;
    },
    get travelling() {
      return trip !== undefined;
    },
    get planting() {
      return gesture === undefined ? -1 : gesture.done;
    },
    goTo(toX, toY, arrive, seconds = 0) {
      gesture = undefined;
      const distance = Math.hypot(toX - at.x, toY - at.y);
      trip = {
        fromX: at.x,
        fromY: at.y,
        toX,
        toY,
        seconds: Math.min(TRIP_LONGEST, TRIP_BASE + TRIP_PER_CELL * distance),
        done: 0,
        arrive,
        gesture: seconds,
      };
    },
    step(seconds) {
      if (gesture !== undefined) {
        gesture.done = Math.min(1, gesture.done + seconds / gesture.seconds);
        if (gesture.done < 1) return;
        const { arrive } = gesture;
        gesture = undefined;
        return arrive();
      }
      if (trip === undefined) return;
      trip.done = Math.min(1, trip.done + seconds / trip.seconds);
      const eased = easeInOut(trip.done);
      at.x = trip.fromX + (trip.toX - trip.fromX) * eased;
      at.y = trip.fromY + (trip.toY - trip.fromY) * eased;
      if (trip.done < 1) return;
      const { toX, toY, arrive } = trip;
      at.x = toX;
      at.y = toY;
      if (trip.gesture > 0) gesture = { seconds: trip.gesture, done: 0, arrive };
      trip = undefined;
      if (gesture === undefined) arrive();
    },
  };
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}
