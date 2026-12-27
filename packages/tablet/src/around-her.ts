import { BUTTERFLY, FORAGING, type Bees } from "@little-forest/animals/bees";
import { COMING, GRAZING, WITH_HER, type Rabbits } from "@little-forest/animals/rabbits";
import type { Around, Side } from "@little-forest/hands/idles";
import { AZIMUTH_DEGREES } from "@little-forest/look-and-sound/meadow-stage";
import { BLOOM, FLOWER, HEALTHY, type Meadow } from "@little-forest/meadow/meadow";

// What is round her in the forest, for her idles (hands' idles.ts; ADR-0047 D2). She is a flat figure seen in profile, so a
// thing is to one side of her on the screen, no further before or behind her than looks beside her.
const RABBIT = { across: 2, deep: 1.1 } as const;
const BLOOMS = { across: 0.95, deep: 0.6 } as const;
// Water this far to her side, in cells, is in her fingers' reach.
const WATER_AT = [0.45, 0.7] as const;
// And how far off a butterfly may be to come to her hand; one that has set out for it may drift further.
const BUTTERFLY_WITHIN = 6;
const BUTTERFLY_DRIFTS = 10;

const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
const [right, near] = [{ x: Math.cos(azimuth), y: -Math.sin(azimuth) }, { x: Math.sin(azimuth), y: Math.cos(azimuth) }];

export function aroundHer({ meadow, rabbits, bees }: { readonly meadow: Meadow; readonly rabbits: Rabbits; readonly bees: Bees }): Around {
  // Which side of her a thing (dx, dy) from her is on, and how far, if it is in this reach.
  function beside(dx: number, dy: number, reach: { across: number; deep: number }): { side: Side; away: number } | undefined {
    const across = dx * right.x + dy * right.y;
    if (Math.abs(across) > reach.across || Math.abs(dx * near.x + dy * near.y) > reach.deep) return undefined;
    return { side: across < 0 ? -1 : 1, away: Math.hypot(dx, dy) };
  }

  return {
    rabbit(x, y, side) {
      let [found, best]: [Side | undefined, number] = [undefined, Infinity];
      for (let k = 0; k < rabbits.count; k += 1) {
        const as = rabbits.state[k];
        if (as !== GRAZING && as !== COMING && as !== WITH_HER) continue;
        const at = beside(rabbits.x[k]! - x, rabbits.y[k]! - y, RABBIT);
        if (at !== undefined && at.away < best && (side === undefined || at.side === side)) [found, best] = [at.side, at.away];
      }
      return found;
    },
    flower(x, y) {
      let [found, best]: [Side | undefined, number] = [undefined, Infinity];
      meadow.flowersNear(x, y, Math.hypot(BLOOMS.across, BLOOMS.deep), (flower) => {
        if (meadow.flowerKind[flower] !== FLOWER || meadow.stage(flower) !== BLOOM || meadow.harm(flower) !== HEALTHY) return;
        const at = beside(meadow.flowerX[flower]! - x, meadow.flowerY[flower]! - y, BLOOMS);
        if (at !== undefined && at.away < best) [found, best] = [at.side, at.away];
      });
      return found;
    },
    water(x, y) {
      for (const away of WATER_AT) {
        for (const side of [1, -1] as const) {
          const [i, j] = [Math.floor(x + right.x * away * side), Math.floor(y + right.y * away * side)];
          if (i >= 0 && j >= 0 && i < meadow.size && j < meadow.size && meadow.open[j * meadow.size + i] === 1) return side;
        }
      }
      return undefined;
    },
    butterfly(x, y, id) {
      let [found, best]: [number | undefined, number] = [undefined, id === undefined ? BUTTERFLY_WITHIN : BUTTERFLY_DRIFTS];
      for (let k = 0; k < bees.count; k += 1) {
        if (bees.kind[k] !== BUTTERFLY || bees.state[k] !== FORAGING || (id !== undefined && bees.id[k] !== id)) continue;
        const away = Math.hypot(bees.x[k]! - x, bees.y[k]! - y);
        if (away < best) [found, best] = [bees.id[k]!, away];
      }
      return found;
    },
  };
}
