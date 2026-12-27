import type { GameEvent } from "@little-forest/hands/events";
import type { Spirit } from "@little-forest/hands/spirit";
import { type SpiritMoment, WAKES_BY, WAKES_FROM } from "@little-forest/look-and-sound/forest-spirit";
import { AZIMUTH_DEGREES } from "@little-forest/look-and-sound/meadow-stage";
import { type Meadow, RIVER_WOKEN, WOKEN_RADIUS } from "@little-forest/meadow/meadow";

// How a forest opens (ADR-0046 D6; Mick, voice.note_58c3e4005f54: "Yes your version of B"; voice.note_93786dcacfa1: "I think we do
// it as as an intro. cutscene where she walks on, does her dance"), an event (hands' events.ts) that plays once at the start of
// every forest, on land that is all desert. The camera comes down the nearly dry riverbed; she walks on from the side of the
// screen; she does a dance of its own (spirit-puppet.ts's wakes) and the green spreads out from her feet; then it rains, over the
// whole map as ever, and the river comes down; and the sun comes out, and the forest is hers. She only watches: nothing in it waits
// for a tap, and none does anything. It goes by its own clock, so it never sticks.
//
// The rain is far too short to turn the desert (meadow.ts's RAIN_MENDS), and the patch she wakes outlasts it by minutes.
export const WALKS_ON = 1;
export const DANCES_FOR = 4.6;
export const RAINS_FOR = 6.5;
// She walks at this pace, and is there by this long after she sets off whatever comes.
const PACE = 2.7;
const THERE_BY = 5;
// The camera starts this far up the river, and comes to rest this far toward the river from where she dances, so that both are in
// sight, over this long.
const FROM_UPRIVER = 8;
const TOWARD_RIVER = 4.1;
const PANS_FOR = 3;
// How far off the middle of the screen, across it, she sets out: past its edge.
const OFF_SCREEN = 12.5;
// The river comes down over this share of the rain, from a moment after it begins.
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
  const rests = { x: dances.x + ((bed.x - dances.x) / away) * TOWARD_RIVER, y: dances.y + ((bed.y - dances.y) / away) * TOWARD_RIVER };
  const upriver = river === undefined ? rests : { x: river.courseAt(bed.y - FROM_UPRIVER), y: bed.y - FROM_UPRIVER };
  // Across the screen, to its right; she comes on from the side away from the river.
  const turn = (AZIMUTH_DEGREES * Math.PI) / 180;
  const right = { x: Math.cos(turn), y: -Math.sin(turn) };
  const over = (dances.x - rests.x) * right.x + (dances.y - rests.y) * right.y;
  const side = over < 0 ? -1 : 1;
  const walks = side * OFF_SCREEN - over;
  spirit.stand(dances.x + right.x * walks, dances.y + right.y * walks);

  let clock = 0;
  let danced: number | undefined;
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
      const t = Math.min(1, clock / PANS_FOR);
      const share = t * t * (3 - 2 * t);
      return { x: upriver.x + (rests.x - upriver.x) * share, y: upriver.y + (rests.y - upriver.y) * share };
    },
    step(seconds) {
      clock += seconds;
      moment = undefined;
      if (danced === undefined) {
        if (clock < WALKS_ON) return true;
        spirit.chase(dances.x, dances.y, PACE);
        if (spirit.travelling && clock < WALKS_ON + THERE_BY) return true;
        spirit.stand(dances.x, dances.y);
        danced = clock;
      }
      const since = clock - danced;
      if (since < DANCES_FOR) {
        moment = "wakes";
        through = since / DANCES_FOR;
        const spread = (through - WAKES_FROM) / (WAKES_BY - WAKES_FROM);
        if (spread > 0) meadow.wake(dances.x, dances.y, WOKEN_RADIUS * Math.sqrt(Math.min(1, spread)));
        return true;
      }
      // However the frames fell, all of it is awake, and the river down, by the end.
      if (!woke) meadow.wake(dances.x, dances.y, WOKEN_RADIUS);
      woke = true;
      const rained = (since - DANCES_FOR) / RAINS_FOR;
      if (rained < 1) {
        meadow.switchTo("rain");
        meadow.riseTo(RIVER_WOKEN * Math.max(0, (rained - COMES_DOWN[0]) / (COMES_DOWN[1] - COMES_DOWN[0])));
        return true;
      }
      meadow.riseTo(RIVER_WOKEN);
      meadow.switchTo("clear");
      return false;
    },
  };
}
