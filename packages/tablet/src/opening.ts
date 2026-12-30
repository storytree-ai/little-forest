import type { GameEvent } from "@little-forest/hands/events";
import type { Spirit } from "@little-forest/hands/spirit";
import { type SpiritMoment, WAKES_BY, WAKES_FROM, WAKES_ROUND, wakesAlong } from "@little-forest/look-and-sound/forest-spirit";
import { AZIMUTH_DEGREES } from "@little-forest/look-and-sound/meadow-stage";
import { type Meadow, RIVER_WOKEN, WOKEN_RADIUS } from "@little-forest/meadow/meadow";

// How a forest opens (ADR-0051 D6): an event (hands' events.ts) that plays once at the start of every forest, on land
// that is all desert. The camera comes down the nearly dry riverbed; she walks in over the edge of the screen, slows and plants
// her feet; she does a slow dance of its own (spirit-puppet.ts's wakes), skipping along round where she stopped, and the green
// comes up wherever she skips; then the river comes down, without rain, and the forest is hers. She only watches: nothing in it
// waits for a tap, and none does anything. It goes by its own clock, so it never sticks.
//
// The river fills by the opening's own magic, not weather. Natural weather is still in its first sunny spell, and no
// switch is held when play begins. The patch she wakes outlasts the opening by minutes.
//
// She sets out as the camera comes to rest, so she comes in over the edge and is never found already on the screen.
export const WALKS_ON = 3.2;
export const STANDS_FOR = 0.9;
export const DANCES_FOR = 8;
export const RIVER_FILLS_FOR = 5.5;
// She walks at this pace, slowing to SLOWEST over the last SLOWS cells, and is there by this long after she sets off whatever comes.
const PACE = 1.9;
const SLOWEST = 0.45;
const SLOWS = 1.4;
const THERE_BY = 9;
// The camera starts this far up the river, and comes to rest this far toward the river from where she dances, so that both are in
// sight, over this long; but no further up or down the screen than DANCE_ALONG while she dances, or the bars would cover her. As
// the river comes down it eases the rest of the way over to it.
const FROM_UPRIVER = 8;
const TOWARD_RIVER = 4.1;
const DANCE_ALONG = 1.6;
const PANS_FOR = 2.6;
const TURNS_FOR = 3;
// How far off the middle of the screen, across it, she sets out: just past its edge. Till then she waits this much further off, for
// the camera begins elsewhere.
const OFF_SCREEN = 10.6;
const WAITS_OFF = 20;
// How far round her feet the green comes as she skips: with her way round, all of the patch.
const GREENS = WOKEN_RADIUS - WAKES_ROUND;
const FILLED_BY = 0.94;
// The river comes down over this share of the filling, from a moment after it begins.
const COMES_DOWN = [0.12, 0.92] as const;

export interface Opening extends GameEvent {
  readonly moment: SpiritMoment | undefined;
  readonly through: number;
}

// Puts her where she walks on from; she dances where she stood, the middle of the map.
export function createOpening(meadow: Meadow, spirit: Spirit): Opening {
  const dances = { x: meadow.size / 2, y: meadow.size / 2 };
  const { river } = meadow;
  // The river where it runs nearest to there.
  let bed = { ...dances };
  if (river !== undefined) {
    let nearest = Infinity;
    for (let y = dances.y - 20; y <= dances.y + 20; y += 0.5) {
      const away = Math.hypot(river.courseAt(y) - dances.x, y - dances.y);
      if (away < nearest) [nearest, bed] = [away, { x: river.courseAt(y), y }];
    }
  }
  const away = Math.hypot(bed.x - dances.x, bed.y - dances.y) || 1;
  // Across the screen, to its right; along the ground toward us is a quarter turn from it.
  const turn = (AZIMUTH_DEGREES * Math.PI) / 180;
  const right = { x: Math.cos(turn), y: -Math.sin(turn) };
  const aside = (across: number, nearer: number) => ({ x: dances.x + right.x * across - right.y * nearer, y: dances.y + right.y * across + right.x * nearer });
  const toBed = { x: ((bed.x - dances.x) / away) * TOWARD_RIVER, y: ((bed.y - dances.y) / away) * TOWARD_RIVER };
  const restsOver = toBed.x * right.x + toBed.y * right.y;
  const restsNearer = toBed.y * right.x - toBed.x * right.y;
  const byRiver = aside(restsOver, restsNearer);
  const rests = aside(restsOver, Math.min(DANCE_ALONG, Math.max(-DANCE_ALONG, restsNearer)));
  const upriver = river === undefined ? rests : { x: river.courseAt(bed.y - FROM_UPRIVER), y: bed.y - FROM_UPRIVER };
  // She comes on from the side away from the river.
  const side = restsOver > 0 ? -1 : 1;
  const from = (off: number): void => {
    const { x, y } = aside(restsOver + side * off, 0);
    spirit.stand(x, y);
  };
  from(OFF_SCREEN + WAITS_OFF);

  let clock = 0;
  let setOut = false;
  let stood: number | undefined;
  let woke = false;
  let moment: SpiritMoment | undefined;
  let through = 0;
  return {
    nearer: 0,
    get moment() {
      return moment;
    },
    get through() {
      return through;
    },
    look() {
      const pan = (a: { x: number; y: number }, b: { x: number; y: number }, through: number) => {
        const t = Math.min(1, through);
        const share = t * t * (3 - 2 * t);
        return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
      };
      const fills = stood === undefined ? 0 : clock - stood - STANDS_FOR - DANCES_FOR;
      return fills > 0 ? pan(rests, byRiver, fills / TURNS_FOR) : pan(upriver, rests, clock / PANS_FOR);
    },
    step(seconds) {
      clock += seconds;
      moment = undefined;
      if (stood === undefined) {
        if (clock < WALKS_ON) return true;
        if (!setOut) from(OFF_SCREEN);
        setOut = true;
        const left = Math.hypot(dances.x - spirit.x, dances.y - spirit.y);
        spirit.chase(dances.x, dances.y, SLOWEST + (PACE - SLOWEST) * Math.min(1, left / SLOWS));
        if (spirit.travelling && clock < WALKS_ON + THERE_BY) return true;
        spirit.stand(dances.x, dances.y);
        stood = clock;
      }
      const since = clock - stood - STANDS_FOR;
      if (since < 0) return true;
      if (since < DANCES_FOR) {
        moment = "wakes";
        through = since / DANCES_FOR;
        const { over: across, nearer } = wakesAlong(through);
        const at = aside(across, nearer);
        spirit.stand(at.x, at.y);
        const spread = (through - WAKES_FROM) / (WAKES_BY - WAKES_FROM);
        if (spread > 0) meadow.wake(at.x, at.y, GREENS * Math.min(1, 0.35 + 2 * spread));
        // And as she lifts her arms it fills out to the whole of its round.
        const lifts = (through - WAKES_BY) / (FILLED_BY - WAKES_BY);
        if (lifts > 0) meadow.wake(dances.x, dances.y, GREENS + (WOKEN_RADIUS - GREENS) * Math.min(1, lifts));
        return true;
      }
      spirit.stand(dances.x, dances.y);
      // However the frames fell, all of it is awake, and the river down, by the end.
      if (!woke) meadow.wake(dances.x, dances.y, WOKEN_RADIUS);
      woke = true;
      const filled = (since - DANCES_FOR) / RIVER_FILLS_FOR;
      if (filled < 1) {
        meadow.riseTo(RIVER_WOKEN * Math.max(0, (filled - COMES_DOWN[0]) / (COMES_DOWN[1] - COMES_DOWN[0])));
        return true;
      }
      meadow.riseTo(RIVER_WOKEN);
      return false;
    },
  };
}
