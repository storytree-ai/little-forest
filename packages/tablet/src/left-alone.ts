import { createEvents, type Events, type GameEvent } from "@little-forest/hands/events";
import { createIdles, type Idles } from "@little-forest/hands/idles";
import { createPlay, type Play } from "@little-forest/hands/play";
import { createSpirit, type Spirit } from "@little-forest/hands/spirit";
import { createWork, type Work } from "@little-forest/hands/work";
import { TICK_HZ } from "@little-forest/meadow/clock";

import { aroundHer } from "./around-her.ts";
import { createForest, type Forest } from "./forest.ts";
import { createFoxEvent } from "./fox-event.ts";
import { surroundHer } from "./her-work.ts";
import { createHome } from "./home-event.ts";
import { createOpening } from "./opening.ts";
import { createFirstTrust } from "./trust-event.ts";

// For tests (her-work.test.ts, balance-runs.ts): a forest nobody touches (ADR-0051 D1), opened as the game opens it, all desert, her
// own work and the weather doing the rest, wired as main.ts wires them, a tick at a time and as fast as it will go.
export interface LeftAlone {
  readonly forest: Forest;
  readonly spirit: Spirit;
  readonly play: Play;
  readonly work: Work;
  readonly idles: Idles;
  readonly events: Events;
  readonly watched: ReadonlySet<string>;
  tick(): void;
}

export function leaveAlone(seed: number): LeftAlone {
  const forest = createForest(seed, {
    desert: true,
    audience: () => !events.locked,
    her: () => (events.locked && !(scene !== undefined && "idling" in scene) ? undefined : { x: spirit.x, y: spirit.y, works: work.doing !== "stays", plays: work.playmate }),
  });
  const { meadow, rabbits, foxes } = forest;
  let state = seed * 77 + 5;
  const random = (): number => (state = (state * 16807) % 2147483647) / 2147483647;
  const middle = meadow.size / 2;
  const spirit = createSpirit(middle, middle);
  const play = createPlay(meadow, spirit);
  const around = aroundHer(forest);
  const watched = new Set<string>();
  const idles = createIdles({ ...around, animal: (x, y, id) => {
    const at = around.animal(x, y, id);
    if (at !== undefined) watched.add(at.id.split(" ")[0]!);
    return at;
  } });
  const work = createWork(spirit, surroundHer(forest, () => idles.guest !== undefined, random), random);
  let scene: GameEvent | undefined;
  const events = createEvents(
    () => {
      spirit.stand(spirit.x, spirit.y);
      play.pause();
    },
    () => {
      scene = undefined;
      spirit.stand(spirit.x, spirit.y);
    },
  );
  const home = createHome(meadow, spirit, () => play.called);
  const trust = createFirstTrust(meadow, rabbits, spirit, () => idles.now);
  events.begin(createOpening(meadow, spirit));
  play.startOver();
  const STEP = 1 / TICK_HZ;
  return {
    forest,
    spirit,
    play,
    work,
    idles,
    events,
    watched,
    tick() {
      if (foxes.scene !== undefined && !events.locked) events.begin((scene = createFoxEvent(foxes, rabbits, spirit)));
      else if (!events.locked && !forest.health.collapsed) {
        const due = home.due() ?? trust.due();
        if (due !== undefined) events.begin((scene = due));
      }
      events.step(STEP);
      spirit.step(STEP);
      if (!events.locked) play.step(STEP);
      work.step(STEP, !events.locked && !play.called && !forest.health.collapsed);
      idles.step(STEP, !events.locked && !spirit.travelling && spirit.dance === undefined, spirit.x, spirit.y, spirit.dance !== undefined);
      const { x, y } = events.look ?? spirit;
      meadow.follow(x, y);
      forest.tick();
    },
  };
}
