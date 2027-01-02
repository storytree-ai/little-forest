import type { Spirit } from "./spirit.ts";

// What she gets up to left alone (contract_f0f94b5cab47, 2.7; ADR-0051 D1; Mick, voice.note_f9206145fbfc: "it's not really idling, it's more like she's doing
// her work to grow the forest"; voice.note_513284c5a2a2: "she will do different interactions, like maybe chase the bunnies, or
// work towards dancing"). She stays somewhere a while, where she dances and greens the ground once she has stood a pause (play.ts)
// and does the small things of her idles, watching what comes among them (idles.ts); then she strolls a little way to somewhere
// the ground wants her, and stays there. Now and then she runs after a rabbit in play: it always gets away, and loses nothing by
// it (ADR-0047 D7). She is never in a hurry, and never strolls off from a rabbit that is coming to her. A tap or an event has her
// before any of it. In meadow cells, and seconds of real time.
// A fox that tries for a rabbit near her comes before all of that but a tap or an event: she runs at it, and it goes (contract 4.11, ADR-0052 D6).
export type Doing = "stays" | "strolls" | "chases" | "shoos";

// What the forest round her offers: somewhere to go and dance, from (x, y) and no great way from where she was last left; a rabbit
// near enough to run after, and to where she was last left, by its id, and where that one is while it still plays; whether she can run at (x, y); whether an
// animal is coming to her or with her; and where a fox is that has tried near her, while it wants shooing.
export interface Surroundings {
  spot(x: number, y: number, left: { readonly x: number; readonly y: number }): { x: number; y: number } | undefined;
  rabbit(x: number, y: number, left: { readonly x: number; readonly y: number }): number | undefined;
  find(id: number): { readonly x: number; readonly y: number } | undefined;
  dry(x: number, y: number): boolean;
  company(): boolean;
  fox(): { readonly x: number; readonly y: number } | undefined;
}

export interface Work {
  readonly doing: Doing;
  // The rabbit she is running after, by its id.
  readonly playmate: number | undefined;
  // Moves on, each frame, after the spirit's own step; free: no tap and no event has her.
  step(seconds: number, free: boolean): void;
  // A forest started over.
  startOver(): void;
}

// All to tune by watching. How long she stays in one place: the first time, or after an event; then between the next two; and every
// LONG_EVERY-th time long enough to sit down and lie in the grass. And how much longer, at most, for an animal that is with her.
export const FIRST_STAY = 13;
const STAY = [22, 32] as const;
const LONG_STAY = 65;
const LONG_EVERY = 4;
const COMPANY_STAY = 25;
// With nowhere to go she looks again after this long.
const LOOKS_AGAIN = 4;
// Her pace strolling, in cells a second.
export const STROLL = 1.3;
// A chase: this long after the last, once she has stayed long enough to have danced; for this long; at this speed, a little slower
// than a rabbit bolts; coming up to it and drawing up over this long; and never nearer it than this. She stops with this much
// clear ground before her.
const CHASE_EVERY = 35;
const CHASE_AFTER = 12.5;
export const CHASES_FOR = 5;
const CHASE_SPEED = 2.5;
const CHASE_EASE = 0.7;
const NEVER_NEARER = 1.1;
// Nor nearer a fox she shoos than this.
const NEVER_NEARER_FOX = 2.4;
const LOOKS_AHEAD = 1.1;
// Nor does a chase take her further than this from where she was last left: a stroll can still bring her back.
export const CHASES_WITHIN = 15;

export function createWork(spirit: Spirit, around: Surroundings, random: () => number = Math.random): Work {
  let doing: Doing = "stays";
  let stayed = 0;
  let stay = FIRST_STAY;
  let stays = 0;
  let left = { x: spirit.x, y: spirit.y };
  let sinceChase = CHASE_EVERY;
  let playmate: number | undefined;
  let chased = 0;
  let speed = 0;
  let toward = { x: 0, y: 0 };

  function settle(): void {
    [doing, stayed, playmate, speed] = ["stays", 0, undefined, 0];
    stays += 1;
    stay = stays % LONG_EVERY === 0 ? LONG_STAY : STAY[0] + (STAY[1] - STAY[0]) * random();
  }

  // Eases her run on `toward`, or, not running on, to a stop; whether she still goes.
  function runsOn(on: boolean, seconds: number): boolean {
    speed = Math.min(CHASE_SPEED, Math.max(0, speed + ((on ? 1 : -1) * CHASE_SPEED * seconds) / CHASE_EASE));
    if (speed > 0) spirit.chase(spirit.x + toward.x, spirit.y + toward.y, speed);
    else spirit.stand(spirit.x, spirit.y);
    return speed > 0;
  }
  const clearAhead = (): boolean => around.dry(spirit.x + toward.x * LOOKS_AHEAD, spirit.y + toward.y * LOOKS_AHEAD);

  function shoo(seconds: number, fox: { readonly x: number; readonly y: number } | undefined): void {
    const away = fox === undefined ? 0 : Math.hypot(fox.x - spirit.x, fox.y - spirit.y);
    if (fox !== undefined && away > 0) toward = { x: (fox.x - spirit.x) / away, y: (fox.y - spirit.y) / away };
    if (!runsOn(away > NEVER_NEARER_FOX && clearAhead(), seconds) && fox === undefined) settle();
  }

  function chase(seconds: number): void {
    chased += seconds;
    const rabbit = playmate === undefined || chased >= CHASES_FOR ? undefined : around.find(playmate);
    const away = rabbit === undefined ? 0 : Math.hypot(rabbit.x - spirit.x, rabbit.y - spirit.y);
    if (rabbit !== undefined && away > NEVER_NEARER) toward = { x: (rabbit.x - spirit.x) / away, y: (rabbit.y - spirit.y) / away };
    else playmate = undefined;
    if (Math.hypot(spirit.x - left.x, spirit.y - left.y) > CHASES_WITHIN) playmate = undefined;
    if (!clearAhead()) playmate = undefined;
    if (runsOn(playmate !== undefined, seconds)) return;
    sinceChase = 0;
    settle();
  }

  return {
    get doing() {
      return doing;
    },
    get playmate() {
      return playmate;
    },
    step(seconds, free) {
      if (doing !== "chases") sinceChase += seconds;
      if (!free) {
        // Whatever has her has already sent her on her way, or stood her still.
        if (doing !== "stays") settle();
        stayed = 0;
        left = { x: spirit.x, y: spirit.y };
        return;
      }
      const fox = around.fox();
      if (fox !== undefined && doing !== "shoos") [doing, playmate, speed] = ["shoos", undefined, doing === "chases" ? speed : 0];
      if (doing === "shoos") return shoo(seconds, fox);
      if (doing === "chases") return chase(seconds);
      if (spirit.travelling) return;
      if (doing === "strolls") settle();
      stayed += seconds;
      if (spirit.dance !== undefined) return;
      const alone = !around.company();
      if (alone && stayed >= CHASE_AFTER && sinceChase >= CHASE_EVERY) {
        playmate = around.rabbit(spirit.x, spirit.y, left);
        if (playmate !== undefined) {
          [doing, chased, speed] = ["chases", 0, 0];
          return;
        }
      }
      if (stayed < stay || (!alone && stayed < stay + COMPANY_STAY)) return;
      const spot = around.spot(spirit.x, spirit.y, left);
      if (spot === undefined) {
        stayed -= LOOKS_AGAIN;
        return;
      }
      doing = "strolls";
      spirit.goTo(spot.x, spot.y, () => {}, undefined, STROLL);
    },
    startOver() {
      settle();
      [stay, stays, sinceChase, left] = [FIRST_STAY, 0, CHASE_EVERY, { x: spirit.x, y: spirit.y }];
    },
  };
}
