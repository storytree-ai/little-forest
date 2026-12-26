import { before, DROP, type Foxes } from "@little-forest/animals/foxes";
import { GRAZING, type Rabbits } from "@little-forest/animals/rabbits";
import type { GameEvent } from "@little-forest/hands/events";
import type { Spirit } from "@little-forest/hands/spirit";
import type { SpiritMoment } from "@little-forest/look-and-sound/forest-spirit";

// The first fox of a forest as an event (hands' events.ts; ADR-0046 D7, ADR-0047 D3): what the camera looks at, and what the
// spirit does, in each part of the scene the foxes tell (animals' foxes.ts). The foxes keep its time and end it by
// themselves; this only goes along with them, so it can never be stuck. The one tap it asks for, on the rabbit, the cubs or the
// den, gives the rabbit to the cubs.
const UPSET_RUN = 4.6;
// A tap this near the rabbit or the cubs, in cells, is meant for them.
const TAP_REACH = 3;
// She stops this far beside where the rabbit lies, on the screen's left, and comes this near to lift it.
const BESIDE = 1.15;
const LIFTS = 0.5;

export interface FoxEvent extends GameEvent {
  // How she holds herself, if not only standing or running; and how far through that.
  readonly moment: SpiritMoment | undefined;
  readonly through: number;
}

export function createFoxEvent(foxes: Foxes, rabbits: Rabbits, spirit: Spirit): FoxEvent {
  let moment: SpiritMoment | undefined;
  let through = 0;
  let look = { x: spirit.x, y: spirit.y };
  const run = (to: { x: number; y: number }, speed: number): void => spirit.chase(to.x, to.y, Math.max(speed, Math.hypot(to.x - spirit.x, to.y - spirit.y) / 1.4));

  // The middle of the rabbits still out and nibbling, near the den.
  function others(): { x: number; y: number } | undefined {
    let [x, y, many] = [0, 0, 0];
    for (let k = 0; k < rabbits.count; k += 1) {
      if (rabbits.state[k] !== GRAZING || Math.hypot(rabbits.x[k]! - spirit.x, rabbits.y[k]! - spirit.y) > 16) continue;
      [x, y, many] = [x + rabbits.x[k]!, y + rabbits.y[k]!, many + 1];
    }
    return many === 0 ? undefined : { x: x / many, y: y / many };
  }

  return {
    get moment() {
      return moment;
    },
    get through() {
      return through;
    },
    look: () => look,
    step() {
      moment = undefined;
      const { scene } = foxes;
      if (scene === undefined) return false;
      const { phase, fox, rabbit, since, lasts } = scene;
      const { den } = fox;
      through = lasts === undefined ? Math.min(1, since / 2.2) : Math.min(1, since / lasts);
      const middle = (a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const yard = before(den, 2.3);
      switch (phase) {
        case "warning":
        case "hunt":
          look = middle(fox, rabbit);
          break;
        case "caught":
          look = middle(fox, spirit);
          moment = "dismay";
          break;
        case "carry": {
          // After it, a little behind, till it is almost home.
          const away = Math.max(1e-6, Math.hypot(spirit.x - fox.x, spirit.y - fox.y));
          const gap = 1.5;
          if (away > gap) run({ x: fox.x + ((spirit.x - fox.x) / away) * gap, y: fox.y + ((spirit.y - fox.y) / away) * gap }, UPSET_RUN);
          look = middle(fox, spirit);
          break;
        }
        case "drop":
          run(before(den, DROP + 0.1, BESIDE), 3);
          look = yard;
          break;
        case "cubs":
        case "ask":
          run(before(den, DROP + 0.1, BESIDE), 3);
          look = yard;
          if (!spirit.travelling) moment = "looks";
          if (phase === "ask") through = 1;
          break;
        case "give": {
          const by = Math.hypot(rabbit.x - den.x, rabbit.y - den.y);
          run(before(den, by + 0.12, LIFTS), 2.4);
          if (!spirit.travelling || through > 0.25) moment = "gives";
          break;
        }
        case "take":
        case "thanks":
          run(before(den, DROP + 0.1, BESIDE), 1.2);
          break;
        case "others":
          look = others() ?? look;
          break;
      }
      return true;
    },
    tap(x, y) {
      const { scene } = foxes;
      if (scene?.phase !== "ask") return;
      const near = [scene.rabbit, scene.fox.den, ...scene.fox.cubs].some((at) => Math.hypot(at.x - x, at.y - y) <= TAP_REACH);
      if (near) foxes.give();
    },
  };
}
