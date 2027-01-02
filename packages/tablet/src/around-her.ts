import { BUTTERFLY, CIRCLING, FORAGING, type Bees } from "@little-forest/animals/bees";
import { CAUGHT, COMING, GRAZING, SHELTERING, WITH_HER, type Rabbits } from "@little-forest/animals/rabbits";
import type { Around, Place, Side, Watched } from "@little-forest/hands/idles";
import type { Fishes } from "@little-forest/animals/fish";
import type { Foxes } from "@little-forest/animals/foxes";
import type { Frogs } from "@little-forest/animals/frogs";
import type { Herons } from "@little-forest/animals/herons";
import { AZIMUTH_DEGREES } from "@little-forest/look-and-sound/meadow-stage";
import { BLOOM, FLOWER, HEALTHY, type Meadow } from "@little-forest/meadow/meadow";

// What is round her in the forest, for her idles (hands' idles.ts; ADR-0047 D2). She is a flat figure seen in profile, so a
// thing is to one side of her on the screen, no further before or behind her than looks beside her.
const RABBIT = { across: 2, deep: 1.1 } as const;
// A finger on a bloom is over the ground this much behind it, which is where she comes to.
const BLOOMS = { across: 0.95, deep: 0.9 } as const;
// Water this far to her side, in cells, is in her fingers' reach.
const WATER_AT = [0.45, 0.7] as const;
// And no further before or behind her than this, tried straight to her side first.
const WATER_DEEP = [0, 0.3, -0.3, 0.5, -0.5] as const;
// And how far off a butterfly may be to come to her hand, once they are fond enough of her to settle (ADR-0052 D5); one that has set out for it may drift further.
const BUTTERFLY_WITHIN = 6;
const BUTTERFLY_DRIFTS = 10;
// An animal to watch is this near her, on the screen's own ways, and not right before or behind her; and one she is watching may go
// this much further before she loses it.
const WATCHES = { across: 6.5, deep: 3.5, least: 0.6 } as const;
const WATCHES_ON = 1.4;
// How much nearer each kind counts as, in cells, for the rarer sight is the one she turns to; and any that is on the move.
const RARER = { heron: 5, fox: 4, fish: 4, frog: 1.5, rabbit: 1.5, butterfly: 0.5, bee: 0 } as const;
const MOVING = 1.5;
// Where she looks to see each, or puts her hand to it, in cells over the land, as look-and-sound draws them: a rabbit's head, which is also this
// far ahead of its middle; a flower's bloom; and the animals. The heron's is its body's, over its feet.
const HIGH = { heron: 0.7, fox: 0.35, fish: 0.3, frog: 0.15, rabbit: 0.3, butterfly: 1.3, bee: 1.05 } as const;
const HEAD_AHEAD = 0.28;
const BLOOM_HIGH = 0.46;

const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
const [right, near] = [{ x: Math.cos(azimuth), y: -Math.sin(azimuth) }, { x: Math.sin(azimuth), y: Math.cos(azimuth) }];

// Where a rabbit's head is: ahead of its middle, and lower on a small one.
export function rabbitsHead(rabbits: Rabbits, k: number, meadow: Meadow): Place {
  const size = 0.5 + 0.5 * rabbits.grown[k]!;
  const [x, y] = [rabbits.x[k]! + Math.cos(rabbits.heading[k]!) * HEAD_AHEAD * size, rabbits.y[k]! + Math.sin(rabbits.heading[k]!) * HEAD_AHEAD * size];
  return { x, y, high: meadow.heightAt(x, y) + HIGH.rabbit * size };
}

// The animals out where she can see them.
export interface Animals {
  readonly meadow: Meadow;
  readonly rabbits: Rabbits;
  readonly bees: Bees;
  readonly foxes: Foxes;
  readonly frogs: Frogs;
  readonly fish: Fishes;
  readonly herons: Herons;
}

export function aroundHer({ meadow, rabbits, bees, foxes, frogs, fish, herons }: Animals): Around {
  // Shows each to `see`: its kind and which it is, where it is, whether it is on the move, and how high up it is, 0 on the ground to 1.
  function each(see: (kind: keyof typeof RARER, id: number | string, x: number, y: number, moving: boolean, up: number, over: number) => void): void {
    const moved = (at: { x: number; y: number; lastX: number; lastY: number }): boolean => Math.hypot(at.x - at.lastX, at.y - at.lastY) > 0.01;
    for (let k = 0; k < rabbits.count; k += 1) {
      if (rabbits.under[k]! > 0 || rabbits.state[k] === CAUGHT || rabbits.state[k] === SHELTERING) continue;
      see("rabbit", rabbits.id[k]!, rabbits.x[k]!, rabbits.y[k]!, moved({ x: rabbits.x[k]!, y: rabbits.y[k]!, lastX: rabbits.lastX[k]!, lastY: rabbits.lastY[k]! }), 0, 0);
    }
    for (const fox of foxes.foxes) {
      if (fox.under === 0) see("fox", fox.id, fox.x, fox.y, moved(fox), 0, 0);
      fox.cubs.forEach((cub, k) => {
        if (cub.out === 1) see("fox", `${fox.id}'s cub ${k}`, cub.x, cub.y, moved(cub), 0, 0);
      });
    }
    for (const frog of frogs.frogs) see("frog", frog.id, frog.x, frog.y, frog.hop > 0, 0, 0);
    for (const one of fish.fish) if (one.leap > 0) see("fish", one.id, one.x, one.y, true, 0, 0);
    const { heron } = herons;
    if (heron !== undefined) see("heron", heron.id, heron.x, heron.y, moved(heron), Math.min(1, 0.35 + heron.high / 3), heron.high);
    for (let k = 0; k < bees.count; k += 1) see(bees.kind[k] === BUTTERFLY ? "butterfly" : "bee", bees.id[k]!, bees.x[k]!, bees.y[k]!, false, 0.5, 0);
  }

  // Which side of her a thing (dx, dy) from her is on, and how far, if it is in this reach.
  function beside(dx: number, dy: number, reach: { across: number; deep: number }): { side: Side; away: number } | undefined {
    const across = dx * right.x + dy * right.y;
    if (Math.abs(across) > reach.across || Math.abs(dx * near.x + dy * near.y) > reach.deep) return undefined;
    return { side: across < 0 ? -1 : 1, away: Math.hypot(dx, dy) };
  }

  function rabbitBy(x: number, y: number, side?: Side): { side: Side; rabbit: number } | undefined {
    let [found, best]: [{ side: Side; rabbit: number } | undefined, number] = [undefined, Infinity];
    for (let k = 0; k < rabbits.count; k += 1) {
      const as = rabbits.state[k];
      if (as !== GRAZING && as !== COMING && as !== WITH_HER) continue;
      const at = beside(rabbits.x[k]! - x, rabbits.y[k]! - y, RABBIT);
      if (at !== undefined && at.away < best && (side === undefined || at.side === side)) [found, best] = [{ side: at.side, rabbit: k }, at.away];
    }
    return found;
  }
  function flowerBy(x: number, y: number, side?: Side): { side: Side; flower: number } | undefined {
    let [found, best]: [{ side: Side; flower: number } | undefined, number] = [undefined, Infinity];
    meadow.flowersNear(x, y, Math.hypot(BLOOMS.across, BLOOMS.deep), (flower) => {
      if (meadow.flowerKind[flower] !== FLOWER || meadow.stage(flower) !== BLOOM || meadow.harm(flower) !== HEALTHY) return;
      const at = beside(meadow.flowerX[flower]! - x, meadow.flowerY[flower]! - y, BLOOMS);
      if (at !== undefined && at.away < best && (side === undefined || at.side === side)) [found, best] = [{ side: at.side, flower }, at.away];
    });
    return found;
  }
  function waterBy(x: number, y: number, only?: Side): { side: Side; x: number; y: number } | undefined {
    for (const deep of WATER_DEEP) {
      for (const away of WATER_AT) {
        for (const side of [1, -1] as const) {
          if (only !== undefined && side !== only) continue;
          const [wx, wy] = [x + right.x * away * side + near.x * deep, y + right.y * away * side + near.y * deep];
          const [i, j] = [Math.floor(wx), Math.floor(wy)];
          if (i >= 0 && j >= 0 && i < meadow.size && j < meadow.size && meadow.open[j * meadow.size + i] === 1) return { side, x: wx, y: wy };
        }
      }
    }
    return undefined;
  }
  // How high the top of the water is there.
  function surfaceAt(x: number, y: number): number {
    const { river } = meadow;
    if (river?.within(x, y) === true) return Math.max(meadow.heightAt(x, y), river.surface(river.near(x, y).at, meadow.riverLevel));
    return meadow.heightAt(x, y) + meadow.depth[Math.floor(y) * meadow.size + Math.floor(x)]!;
  }
  const over = (x: number, y: number, high: number): Place => ({ x, y, high: meadow.heightAt(x, y) + high });

  return {
    rabbit: (x, y, side) => rabbitBy(x, y, side)?.side,
    flower: (x, y) => flowerBy(x, y)?.side,
    water: (x, y) => waterBy(x, y)?.side,
    where(doing, x, y, side, id) {
      if (doing === "offers") {
        const k = rabbitBy(x, y, side)?.rabbit;
        return k === undefined ? undefined : rabbitsHead(rabbits, k, meadow);
      }
      if (doing === "smells") {
        const flower = flowerBy(x, y, side)?.flower;
        return flower === undefined ? undefined : over(meadow.flowerX[flower]!, meadow.flowerY[flower]!, BLOOM_HIGH);
      }
      if (doing === "trails") {
        const water = waterBy(x, y, side);
        return water === undefined ? undefined : { x: water.x, y: water.y, high: surfaceAt(water.x, water.y) };
      }
      let found: Place | undefined;
      if (doing === "watches")
        each((kind, which, ax, ay, _moving, _up, aloft) => {
          if (`${kind} ${which}` === id) found = over(ax, ay, HIGH[kind] + aloft);
        });
      return found;
    },
    butterfly(x, y, id) {
      if (!bees.settles(BUTTERFLY)) return undefined;
      let [found, best]: [number | undefined, number] = [undefined, id === undefined ? BUTTERFLY_WITHIN : BUTTERFLY_DRIFTS];
      for (let k = 0; k < bees.count; k += 1) {
        if (bees.kind[k] !== BUTTERFLY || (bees.state[k] !== FORAGING && bees.state[k] !== CIRCLING) || (id !== undefined && bees.id[k] !== id)) continue;
        const away = Math.hypot(bees.x[k]! - x, bees.y[k]! - y);
        if (away < best) [found, best] = [bees.id[k]!, away];
      }
      return found;
    },
    animal(x, y, wanted) {
      let [found, best]: [Watched | undefined, number] = [undefined, Infinity];
      each((kind, which, ax, ay, moving, up) => {
        const id = `${kind} ${which}`;
        if (wanted !== undefined && id !== wanted) return;
        const [dx, dy] = [ax - x, ay - y];
        const across = dx * right.x + dy * right.y;
        const nearer = dx * near.x + dy * near.y;
        const more = wanted === undefined ? 1 : WATCHES_ON;
        if (Math.abs(across) > WATCHES.across * more || Math.abs(nearer) > WATCHES.deep * more || (wanted === undefined && Math.abs(across) < WATCHES.least)) return;
        const away = Math.hypot(dx, dy);
        const score = away - RARER[kind] - (moving ? MOVING : 0);
        if (score >= best) return;
        // One at her feet she bows to, less the further off it is, and less again for one behind her, higher up the screen.
        const high = up > 0 ? up : -Math.max(0.15, 1 - away / 6) - 0.08 * nearer;
        [found, best] = [{ id, across, high: Math.min(1, Math.max(-1, high)) }, score];
      });
      return found;
    },
  };
}
