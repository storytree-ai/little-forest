// The forest spirit, a little shadow-girl: she never steers it. It runs along the ground, easing in and out, to where
// she tapped and acts there on arrival (its run cycle is drawn by look-and-sound's forest-spirit); sent to use a power,
// it dances that power's dance there (ADR-0040 D2), and the power works as it dances, on its beats. A tap while it
// travels or dances turns it from where it is toward the new spot, and only the newest tap acts, so mashing never queues
// a crowd of actions. In meadow cells, in seconds of real time (it moves every frame, between the meadow's ticks).

// A trip takes a moment plus a little more the further it goes, never long, nor so quick that the land rushes by as the
// camera goes with it (ADR-0040 D5).
const TRIP_BASE = 0.7;
const TRIP_PER_CELL = 0.16;
const TRIP_LONGEST = 3.2;
// Each of her powers, and the dance it is: greening and rain.
export type Dance = "green" | "rain";
// Seconds a dance takes. Greening is a slow, skipping dance; rain is a little shorter. Beat k falls halfway through its
// share of either dance, as its skip or sway comes to its height.
export const DANCE_SECONDS = 4.8;
export const RAIN_DANCE_SECONDS = 3.2;
export const BEATS = 4;

// A dance to do on arrival, and what it does on each beat (0 to BEATS - 1).
export interface Dancing {
  readonly dance: Dance;
  beat?(k: number): void;
}

export interface Spirit {
  readonly x: number;
  readonly y: number;
  readonly travelling: boolean;
  // The dance it is dancing, undefined when it is not; and how far through it is, 0 to 1, or -1.
  readonly dance: Dance | undefined;
  readonly dancing: number;
  // Runs to (x, y), dances there if told a dance, and calls arrive as it has done, dropping whatever it was on its way
  // to do or dancing. Where it stands already, it dances at once. Given a pace, in cells a second, it goes no faster: a stroll.
  goTo(x: number, y: number, arrive: () => void, dancing?: Dancing, pace?: number): void;
  // In an event (events.ts) or after a rabbit in play (work.ts), where she goes is not her taps': runs on toward (x, y), up to `speed` cells a
  // second, told again each frame as that moves. A trip, a dance or standing still ends it.
  chase(x: number, y: number, speed: number): void;
  step(seconds: number): void;
  // Stands at (x, y) at once, dropping whatever it was doing: a forest started over.
  stand(x: number, y: number): void;
}

export function createSpirit(x: number, y: number): Spirit {
  const at = { x, y };
  let trip: { fromX: number; fromY: number; toX: number; toY: number; seconds: number; done: number; arrive: () => void; dancing: Dancing | undefined } | undefined;
  let chasing: { x: number; y: number; speed: number } | undefined;
  let dance: { dancing: Dancing; done: number; beats: number; arrive: () => void } | undefined;

  return {
    get x() {
      return at.x;
    },
    get y() {
      return at.y;
    },
    get travelling() {
      return trip !== undefined || (chasing !== undefined && Math.hypot(chasing.x - at.x, chasing.y - at.y) > 1e-3);
    },
    get dance() {
      return dance?.dancing.dance;
    },
    get dancing() {
      return dance === undefined ? -1 : dance.done;
    },
    goTo(toX, toY, arrive, dancing, pace) {
      dance = chasing = undefined;
      const distance = Math.hypot(toX - at.x, toY - at.y);
      if (distance === 0 && dancing !== undefined) {
        trip = undefined;
        dance = { dancing, done: 0, beats: 0, arrive };
        return;
      }
      trip = {
        fromX: at.x,
        fromY: at.y,
        toX,
        toY,
        seconds: pace === undefined ? Math.min(TRIP_LONGEST, TRIP_BASE + TRIP_PER_CELL * distance) : TRIP_BASE + distance / pace,
        done: 0,
        arrive,
        dancing,
      };
    },
    chase(x, y, speed) {
      trip = dance = undefined;
      chasing = { x, y, speed };
    },
    step(seconds) {
      if (chasing !== undefined) {
        const away = Math.hypot(chasing.x - at.x, chasing.y - at.y);
        const share = away === 0 ? 0 : Math.min(1, (chasing.speed * seconds) / away);
        at.x += (chasing.x - at.x) * share;
        at.y += (chasing.y - at.y) * share;
        return;
      }
      if (dance !== undefined) {
        const now = dance;
        now.done = Math.min(1, now.done + seconds / (now.dancing.dance === "green" ? DANCE_SECONDS : RAIN_DANCE_SECONDS));
        while (now.beats < BEATS && now.done >= (now.beats + 0.5) / BEATS) {
          now.beats += 1;
          now.dancing.beat?.(now.beats - 1);
        }
        if (now.done < 1) return;
        dance = undefined;
        return now.arrive();
      }
      if (trip === undefined) return;
      trip.done = Math.min(1, trip.done + seconds / trip.seconds);
      const eased = easeInOut(trip.done);
      at.x = trip.fromX + (trip.toX - trip.fromX) * eased;
      at.y = trip.fromY + (trip.toY - trip.fromY) * eased;
      if (trip.done < 1) return;
      const { toX, toY, arrive, dancing } = trip;
      at.x = toX;
      at.y = toY;
      trip = undefined;
      if (dancing !== undefined) dance = { dancing, done: 0, beats: 0, arrive };
      else arrive();
    },
    stand(x, y) {
      trip = dance = chasing = undefined;
      [at.x, at.y] = [x, y];
    },
  };
}

function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}
