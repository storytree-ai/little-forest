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

// How the girl Mick locked goes instead (ADR-0061): at a pace her legs can keep, a child's, so that her feet stay on the ground. A
// trip sets off and draws up this gently, goes at a walk to a tap close by and faster the further it is, and keeps its way when a
// new tap turns it. In cells and seconds; all numbers to tune by watching. Her legs' share of it is look-and-sound's girl-legs.ts.
export interface Trips {
  // Her pace to a tap no further than `near`, and to one as far as `far`, or further.
  readonly walk: number;
  readonly near: number;
  readonly run: number;
  readonly far: number;
  // How quickly she gains pace and turns, and how quickly she loses it as she draws up.
  readonly gains: number;
  readonly slows: number;
  // No trip takes longer than this, to a tap as far off as the screen can show one.
  readonly longest: number;
  readonly furthest: number;
}
export const GIRL_TRIPS: Trips = { walk: 1.25, near: 2, run: 3.4, far: 8, gains: 4, slows: 3, longest: 7, furthest: 20 };
// The slowest she comes up to the tap, and the steps her going is reckoned in.
const CREEPS = 0.3;
const TRIP_STEP = 1 / 120;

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

// Given `trips`, it goes as the girl Mick locked does; without, as the flat girl.
export function createSpirit(x: number, y: number, trips?: Trips): Spirit {
  const at = { x, y };
  let trip: { fromX: number; fromY: number; toX: number; toY: number; seconds: number; done: number; pace: number; arrive: () => void; dancing: Dancing | undefined } | undefined;
  // How fast she is going, in cells a second: only her trips go by it.
  let going = { x: 0, y: 0 };
  let chasing: { x: number; y: number; speed: number } | undefined;
  let dance: { dancing: Dancing; done: number; beats: number; arrive: () => void } | undefined;

  // Moves the girl Mick locked on toward (toX, toY); whether she is there.
  function walksOn({ toX, toY, pace }: { toX: number; toY: number; pace: number }, seconds: number, { gains, slows }: Trips): boolean {
    for (let left = seconds; left > 1e-9; left -= TRIP_STEP) {
      const step = Math.min(left, TRIP_STEP);
      const [dx, dy] = [toX - at.x, toY - at.y];
      const away = Math.hypot(dx, dy);
      const speed = Math.hypot(going.x, going.y);
      if (away <= Math.max(speed, CREEPS) * step) return true;
      const wanted = Math.max(CREEPS, Math.min(pace, Math.sqrt(2 * slows * away)));
      const [turnX, turnY] = [(dx / away) * wanted - going.x, (dy / away) * wanted - going.y];
      const share = Math.min(1, (gains * step) / (Math.hypot(turnX, turnY) || 1));
      going = { x: going.x + turnX * share, y: going.y + turnY * share };
      at.x += going.x * step;
      at.y += going.y * step;
    }
    return false;
  }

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
        going = { x: 0, y: 0 };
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
        pace: trips === undefined ? 0 : (pace ?? trips.walk + (trips.run - trips.walk) * Math.min(1, Math.max(0, (distance - trips.near) / (trips.far - trips.near)))),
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
        const [dx, dy] = [(chasing.x - at.x) * share, (chasing.y - at.y) * share];
        at.x += dx;
        at.y += dy;
        if (seconds > 0) going = { x: dx / seconds, y: dy / seconds };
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
      if (trips !== undefined) {
        if (!walksOn(trip, seconds, trips)) return;
      } else {
        trip.done = Math.min(1, trip.done + seconds / trip.seconds);
        const eased = easeInOut(trip.done);
        at.x = trip.fromX + (trip.toX - trip.fromX) * eased;
        at.y = trip.fromY + (trip.toY - trip.fromY) * eased;
        if (trip.done < 1) return;
      }
      const { toX, toY, arrive, dancing } = trip;
      at.x = toX;
      at.y = toY;
      trip = undefined;
      going = { x: 0, y: 0 };
      if (dancing !== undefined) dance = { dancing, done: 0, beats: 0, arrive };
      else arrive();
    },
    stand(x, y) {
      trip = dance = chasing = undefined;
      going = { x: 0, y: 0 };
      [at.x, at.y] = [x, y];
    },
  };
}

function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}
