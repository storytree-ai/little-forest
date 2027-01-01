import { COMING, type Rabbits, TRUSTING, WITH_HER } from "@little-forest/animals/rabbits";
import type { GameEvent } from "@little-forest/hands/events";
import { type Idling, SAT_BY, type Side } from "@little-forest/hands/idles";
import type { Spirit } from "@little-forest/hands/spirit";
import { AZIMUTH_DEGREES } from "@little-forest/look-and-sound/meadow-stage";
import { DAY_SECONDS, DUSK_SECONDS } from "@little-forest/meadow/day";
import type { Meadow } from "@little-forest/meadow/meadow";

import { rabbitsHead } from "./around-her.ts";
import { HEADS_HOME } from "./home-event.ts";

// The first rabbit to trust her (ADR-0047 D3, D4), an event (hands' events.ts) seen whole once in a forest: as the first to come right
// up to her is nearly there, the camera comes in on the two of them, she holds a hand out low, and it creeps the last of the way,
// sniffs her and rubs its chin on her. But for coming round to her side, where it is seen, the rabbit does only what its trust has it do anyway (animals' rabbits.ts), so it is no
// different from the others and none is marked as hers (D5). She only watches: no tap does anything in it. Its own clock ends it
// whatever comes; and if a fox, the dusk or anything else calls the rabbit away first it ends there, and the next to come is the first.

// It begins with the rabbit this near her, in cells: it is there about as the camera is.
const NEARLY_THERE = 2;
// From when it is there, long enough to sniff her and rub its chin on her, or to flop or leap by her.
const GREETS_FOR = 4.9;
export const TRUST_MOST = 11;
// Her hand comes down over the last of it.
const LETS_DOWN = 0.8;
const HOLDS_OUT = 1;

const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;

export interface TrustEvent extends GameEvent {
  // How she holds herself: her idles' own poses (hands' idles.ts); undefined once it is over.
  readonly idling: Idling | undefined;
}

export interface FirstTrust {
  // The event, if a rabbit that trusts her is nearly there and none has been seen in this forest: begin it.
  due(): TrustEvent | undefined;
  // A forest started over: its rabbits have yet to trust her.
  startOver(): void;
}

// at: what she is idling at now, which she goes on from.
export function createFirstTrust(meadow: Meadow, rabbits: Rabbits, spirit: Spirit, at: () => Idling | undefined = () => undefined): FirstTrust {
  let seen = false;

  const away = (rabbit: number): number => Math.hypot(rabbits.x[rabbit]! - spirit.x, rabbits.y[rabbit]! - spirit.y);
  // Which side of the screen (x, y) is on from her.
  const sideOf = (x: number, y: number): Side => ((x - spirit.x) * Math.cos(azimuth) - (y - spirit.y) * Math.sin(azimuth) < 0 ? -1 : 1);

  function greet(comer: number): TrustEvent {
    const id = rabbits.id[comer]!;
    // Sitting or lying in the grass she stays down, sitting; else she crouches.
    const was = at();
    const sits = was?.doing === "sits" || was?.doing === "lies";
    // It comes round to the nearer side of her on the screen, or she would hide it; she turns to where it will be.
    rabbits.comeRound(comer, sideOf(rabbits.x[comer]!, rabbits.y[comer]!) < 0 ? Math.PI - azimuth : -azimuth);
    const side = sideOf(rabbits.spotX[comer]!, rabbits.spotY[comer]!);
    let idling: Idling | undefined = {
      doing: sits ? "sits" : "offers",
      seconds: was?.doing === "sits" || was?.doing === "offers" ? was.seconds : sits ? SAT_BY : 0,
      left: TRUST_MOST,
      side,
      held: was?.held ?? 0,
    };
    let look = { x: spirit.x, y: spirit.y };
    let [clock, by] = [0, 0];
    return {
      get idling() {
        return idling;
      },
      look: () => look,
      step(seconds) {
        clock += seconds;
        const rabbit = rabbits.indexOf(id);
        const there = rabbit >= 0 && rabbits.state[rabbit] === WITH_HER;
        if (there) by += seconds;
        // One that never gets to her has had its time too, or it would begin again at once.
        if (by >= GREETS_FOR || clock >= TRUST_MOST) seen = true;
        if (seen || rabbit < 0 || !(there || rabbits.state[rabbit] === COMING)) {
          idling = undefined;
          return false;
        }
        look = { x: (spirit.x + rabbits.x[rabbit]!) / 2, y: (spirit.y + rabbits.y[rabbit]!) / 2 };
        const left = Math.min(TRUST_MOST - clock, GREETS_FOR - by);
        const { doing, seconds: since, held } = idling!;
        idling = { doing, side, at: rabbitsHead(rabbits, rabbit, meadow), seconds: since + seconds, left, held: Math.min(1, left / LETS_DOWN, held + seconds / HOLDS_OUT) };
        return true;
      },
    };
  }

  return {
    due() {
      if (seen || spirit.travelling || spirit.dance !== undefined) return undefined;
      // Nor so late that her going home would wait for it.
      const goes = DAY_SECONDS + DUSK_SECONDS - HEADS_HOME;
      const hour = meadow.time.seconds;
      if (hour > goes - TRUST_MOST - 2 && hour < DAY_SECONDS + DUSK_SECONDS) return undefined;
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
        if (rabbits.state[rabbit] === COMING && rabbits.cameAt[rabbit]! >= TRUSTING && away(rabbit) <= NEARLY_THERE) return greet(rabbit);
      }
      return undefined;
    },
    startOver() {
      seen = false;
    },
  };
}
