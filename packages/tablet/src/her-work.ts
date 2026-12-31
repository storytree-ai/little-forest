import { COMING, GATHERED, GRAZING, STARTLED, WARY, WATCHING, WITH_HER, type Rabbits } from "@little-forest/animals/rabbits";
import { SETTLED, type Bees } from "@little-forest/animals/bees";
import type { Foxes } from "@little-forest/animals/foxes";
import { BESIDE, type Frogs } from "@little-forest/animals/frogs";
import type { Surroundings } from "@little-forest/hands/work";
import { GREEN_GROUND, type Meadow } from "@little-forest/meadow/meadow";

// What the forest round her offers for the work she does left alone (hands' work.ts; ADR-0051 D1).

// Where she may stroll to: this far, in cells, in one of this many ways, but no further than ROAMS from where she was last left, so a
// child who looks away and back finds her about where she was; with this much room round her there.
const STROLLS = [3, 4.5, 6] as const;
const WAYS = 12;
const ROAMS = 11;
const ROOM = 0.45;
// She looks at the ground this far round a place. A bare cell there that would keep its green counts whole; one of desert, whose green
// goes again when she does (ADR-0046 D4), counts this much; and up to this much more is chance, so she is not always at the same.
const DANCES_OVER = 2.5;
const ON_DESERT = 0.35;
const CHANCE = 0.35;
// A rabbit to run after is this near, in cells, and no nearer than it takes for a run to be one; and she runs clear of still things.
const PLAYS = [1.8, 9] as const;
const RUNS_CLEAR = 0.2;

// guest: whether a butterfly is on her hand or coming to it.
export function surroundHer({ meadow, bees, rabbits, foxes, frogs }: { readonly meadow: Meadow; readonly bees: Bees; readonly rabbits: Rabbits; readonly foxes: Foxes; readonly frogs: Frogs }, guest: () => boolean = () => false, random: () => number = Math.random): Surroundings {
  const { size } = meadow;
  const { min, max } = meadow.reach;
  const inReach = (x: number, y: number): boolean => x >= min + 1 && y >= min + 1 && x <= max - 1 && y <= max - 1;
  const wet = (x: number, y: number): boolean => meadow.open[Math.floor(y) * size + Math.floor(x)] === 1;

  // How much of the ground round (x, y) wants her, 0 to 1.
  function wants(x: number, y: number): number {
    let [bare, all] = [0, 0];
    const far = Math.ceil(DANCES_OVER);
    for (let j = Math.floor(y) - far; j <= Math.floor(y) + far; j += 1) {
      for (let i = Math.floor(x) - far; i <= Math.floor(x) + far; i += 1) {
        if (i < 0 || j < 0 || i >= size || j >= size || Math.hypot(i + 0.5 - x, j + 0.5 - y) > DANCES_OVER) continue;
        const cell = j * size + i;
        all += 1;
        if (meadow.open[cell] === 1 || meadow.ground[cell]! >= GREEN_GROUND) continue;
        bare += meadow.desert[cell]! > 0 ? ON_DESERT : 1;
      }
    }
    return bare / all;
  }

  // Whether the way there is dry all along.
  function dryWay(x: number, y: number, toX: number, toY: number): boolean {
    const steps = Math.ceil(Math.hypot(toX - x, toY - y) * 2);
    for (let k = 1; k <= steps; k += 1) if (wet(x + ((toX - x) * k) / steps, y + ((toY - y) * k) / steps)) return false;
    return true;
  }

  return {
    spot(x, y, left) {
      let [found, best]: [{ x: number; y: number } | undefined, number] = [undefined, -Infinity];
      const turned = random() * Math.PI * 2;
      for (const far of STROLLS) {
        for (let way = 0; way < WAYS; way += 1) {
          const angle = turned + (way / WAYS) * Math.PI * 2;
          const [toX, toY] = [x + far * Math.cos(angle), y + far * Math.sin(angle)];
          if (!inReach(toX, toY) || Math.hypot(toX - left.x, toY - left.y) > ROAMS) continue;
          const score = wants(toX, toY) + CHANCE * random();
          if (score <= best || !dryWay(x, y, toX, toY)) continue;
          const at = meadow.room(toX, toY, ROOM);
          if (at === undefined || Math.hypot(at.x - toX, at.y - toY) > 1 || !dryWay(x, y, at.x, at.y)) continue;
          [found, best] = [at, score];
        }
      }
      return found;
    },
    rabbit(x, y, left) {
      // Not at dusk, when they make for home; nor with a fox about, or rain, which come before her.
      if (foxes.scene !== undefined || meadow.time.phase !== "day" || meadow.weather === "rain") return undefined;
      let [found, best]: [number | undefined, number] = [undefined, Infinity];
      for (let k = 0; k < rabbits.count; k += 1) {
        if (rabbits.state[k] === WARY || rabbits.state[k] === GATHERED) return undefined;
        if (rabbits.state[k] !== GRAZING && rabbits.state[k] !== WATCHING) continue;
        const away = Math.hypot(rabbits.x[k]! - x, rabbits.y[k]! - y);
        if (away < PLAYS[0] || away > PLAYS[1] || away >= best || Math.hypot(rabbits.x[k]! - left.x, rabbits.y[k]! - left.y) > ROAMS || !dryWay(x, y, rabbits.x[k]!, rabbits.y[k]!)) continue;
        [found, best] = [rabbits.id[k]!, away];
      }
      return found;
    },
    find(id) {
      const k = rabbits.indexOf(id);
      const as = k < 0 ? undefined : rabbits.state[k];
      return as === GRAZING || as === WATCHING || as === STARTLED || as === COMING || as === WITH_HER ? { x: rabbits.x[k]!, y: rabbits.y[k]! } : undefined;
    },
    dry(x, y) {
      const free = inReach(x, y) ? meadow.room(x, y, RUNS_CLEAR, false) : undefined;
      return free !== undefined && free.x === x && free.y === y;
    },
    company() {
      if (guest()) return true;
      for (let k = 0; k < bees.count; k += 1) if (bees.state[k] === SETTLED) return true;
      if (frogs.frogs.some(({ state }) => state === BESIDE)) return true;
      for (let k = 0; k < rabbits.count; k += 1) if (rabbits.state[k] === COMING || rabbits.state[k] === WITH_HER || rabbits.state[k] === GATHERED) return true;
      return false;
    },
    fox: () => foxes.shooing,
  };
}
