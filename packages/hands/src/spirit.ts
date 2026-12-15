// The forest spirit, a little child-like spirit: she never steers it. It floats in an eased, gentle arc to where she
// tapped and acts there on arrival. A tap while it travels turns it from where it is toward the new spot, and only the
// newest tap acts, so mashing never queues a crowd of actions. In meadow cells, in seconds of real time (it moves
// every frame, between the meadow's ticks).

// How high it hovers over the ground at rest, in cells.
export const HOVER = 0.35;
// A trip takes a moment plus a little more the further it goes, never long.
const TRIP_BASE = 0.5;
const TRIP_PER_CELL = 0.12;
const TRIP_LONGEST = 1.8;
// How high its arc rises over the hover, by distance, at most.
const ARC_PER_CELL = 0.12;
const ARC_HIGHEST = 0.8;

export interface Spirit {
  readonly x: number;
  readonly y: number;
  // Height above the ground, in cells.
  readonly lift: number;
  readonly travelling: boolean;
  // Floats to (x, y) and calls arrive there, dropping whatever it was on its way to do.
  goTo(x: number, y: number, arrive: () => void): void;
  step(seconds: number): void;
}

export function createSpirit(x: number, y: number): Spirit {
  const at = { x, y, lift: HOVER };
  let trip: { fromX: number; fromY: number; fromLift: number; toX: number; toY: number; arc: number; seconds: number; done: number; arrive: () => void } | undefined;

  return {
    get x() {
      return at.x;
    },
    get y() {
      return at.y;
    },
    get lift() {
      return at.lift;
    },
    get travelling() {
      return trip !== undefined;
    },
    goTo(toX, toY, arrive) {
      const distance = Math.hypot(toX - at.x, toY - at.y);
      trip = {
        fromX: at.x,
        fromY: at.y,
        fromLift: at.lift,
        toX,
        toY,
        arc: Math.min(ARC_HIGHEST, ARC_PER_CELL * distance),
        seconds: Math.min(TRIP_LONGEST, TRIP_BASE + TRIP_PER_CELL * distance),
        done: 0,
        arrive,
      };
    },
    step(seconds) {
      if (trip === undefined) return;
      trip.done = Math.min(1, trip.done + seconds / trip.seconds);
      const eased = easeInOut(trip.done);
      at.x = trip.fromX + (trip.toX - trip.fromX) * eased;
      at.y = trip.fromY + (trip.toY - trip.fromY) * eased;
      at.lift = trip.fromLift + (HOVER - trip.fromLift) * eased + trip.arc * Math.sin(Math.PI * trip.done);
      if (trip.done < 1) return;
      const { toX, toY, arrive } = trip;
      trip = undefined;
      at.x = toX;
      at.y = toY;
      at.lift = HOVER;
      arrive();
    },
  };
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}
