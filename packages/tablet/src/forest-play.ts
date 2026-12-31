import { sceneryRound } from "@little-forest/look-and-sound/scenery";
import { DAY_SECONDS, DUSK_SECONDS } from "@little-forest/meadow/day";
import { FOREST_SIZE } from "@little-forest/meadow/meadow";

import { createForest } from "./forest.ts";

// What the play-test an agent drives (capture-forest-play.ts) is made of, apart from the browser: which forests are played and how, what
// a turn is, which places are pictured over and over, what the player and the judge are told, and whether a judgement is whole.
export const [WIDTH, HEIGHT] = [1280, 800];

export type Way = "watcher" | "player" | "wanderer";
export interface Play {
  readonly name: string;
  readonly seed: number;
  readonly way: Way;
  readonly size: "desktop" | "tablet";
}
const WAYS: readonly Way[] = ["watcher", "player", "wanderer"];
const SEEDS = [7, 2, 3, 1];

// This many forests, the first mostly watched, each at the other size from the last; or each of them at both.
export function planPlays(forests: number, both = false): Play[] {
  if (!Number.isInteger(forests) || forests < 1) throw new RangeError(`cannot play ${forests} forests`);
  const plays: Play[] = [];
  for (let k = 0; k < forests; k += 1) {
    const seed = SEEDS[k] ?? 10 + k;
    for (const size of both ? (["desktop", "tablet"] as const) : ([k % 2 === 0 ? "desktop" : "tablet"] as const)) {
      const way = WAYS[plays.length % WAYS.length]!;
      plays.push({ name: `${way}-${seed}-${size}`, seed, way, size });
    }
  }
  return plays;
}

export type Turn = { readonly seconds: number; readonly why: string } & ({ readonly does: "watch" | "switch" } | { readonly does: "tap"; readonly x: number; readonly y: number });
export const [TURN_LEAST, TURN_MOST] = [5, 120];

// A turn as the player types it: watch <seconds> <why>, tap <x> <y> <seconds> <why>, or switch <seconds> <why>.
export function readTurn(words: readonly string[]): Turn {
  const [does, ...rest] = words;
  if (does !== "watch" && does !== "tap" && does !== "switch") throw new Error("a turn is watch, tap or switch");
  const number = (word: string | undefined, called: string): number => {
    if (word === undefined || word.trim() === "" || !Number.isFinite(Number(word))) throw new Error(`${called} is a number, not ${word}`);
    return Number(word);
  };
  const at = does === "tap" ? { x: number(rest.shift(), "x"), y: number(rest.shift(), "y") } : undefined;
  if (at !== undefined && (at.x < 0 || at.x >= WIDTH || at.y < 0 || at.y >= HEIGHT)) throw new Error(`the screen is ${WIDTH} wide and ${HEIGHT} high`);
  const seconds = number(rest.shift(), "how long the clock runs on");
  if (seconds < TURN_LEAST || seconds > TURN_MOST) throw new Error(`the clock runs on ${TURN_LEAST} to ${TURN_MOST} seconds`);
  const why = rest.join(" ").trim();
  if (why === "") throw new Error("end with a few words on what you see and why you do this");
  return at === undefined ? { does: does as "watch" | "switch", seconds, why } : { does: "tap", ...at, seconds, why };
}

export interface Spot {
  readonly called: "water" | "trees" | "open";
  readonly x: number;
  readonly y: number;
  // Where the camera looks to picture it: at it, or as far toward it as keeps the picture on the land living round her while she is about her home.
  readonly look: { readonly x: number; readonly y: number };
}
// How far from where she starts, in cells either way, the places are looked for, and the camera goes for them.
const PLACES_WITHIN = 13;
export const LOOK_WITHIN = 5;

// Three places in this forest, by the river, among pines and in the open, chosen before anything grows.
export function pickPlaces(seed: number): Spot[] {
  const { meadow } = createForest(seed, { size: FOREST_SIZE, desert: true });
  const river = meadow.river!;
  const middle = meadow.size / 2;
  const far = PLACES_WITHIN + 6;
  const pines = sceneryRound(meadow.size, seed, river)({ minX: middle - far, minY: middle - far, maxX: middle + far, maxY: middle + far }).filter(({ kind }) => kind === "pine");
  const off = (x: number, y: number): number => Math.hypot(x - middle, y - middle);
  const pinesWithin = (x: number, y: number, within: number): number => pines.filter((pine) => Math.hypot(pine.x - x, pine.y - y) < within).length;
  const clear = (x: number, y: number): number => Math.min(...pines.map((pine) => Math.hypot(pine.x - x, pine.y - y)));
  const best = (score: (x: number, y: number) => number): { x: number; y: number } => {
    let [found, most] = [{ x: middle, y: middle }, -Infinity];
    for (let y = middle - PLACES_WITHIN + 0.5; y < middle + PLACES_WITHIN; y += 1) {
      for (let x = middle - PLACES_WITHIN + 0.5; x < middle + PLACES_WITHIN; x += 1) {
        const at = score(x, y);
        if (at > most) [found, most] = [{ x, y }, at];
      }
    }
    return found;
  };
  // The nearest bank; the thickest grove, the nearer the better; and the clearest ground that is neither.
  const water = best((x, y) => (!river.within(x, y) && river.within(x, y, 1.5) ? -off(x, y) : -Infinity));
  const trees = best((x, y) => (river.within(x, y, 3) ? -Infinity : 10 * pinesWithin(x, y, 2.5) - off(x, y)));
  const open = best((x, y) => (river.within(x, y, 5) || off(x, y) > 10 ? -Infinity : Math.min(5, clear(x, y)) - 0.1 * off(x, y)));
  const toward = (at: number): number => Math.min(middle + LOOK_WITHIN, Math.max(middle - LOOK_WITHIN, at));
  const spot = (called: Spot["called"], { x, y }: { x: number; y: number }): Spot => ({ called, x, y, look: { x: toward(x), y: toward(y) } });
  return [spot("water", water), spot("trees", trees), spot("open", open)];
}

const HOW: Record<Way, string> = {
  watcher: "You mostly watch. Tap at most five or six times in the whole play, and only when something on the screen truly draws you. Let the clock run on 60 to 120 seconds a turn.",
  player: "You play as a curious small child does: tap what draws you, then watch what comes of it. About half your turns are taps. Let the clock run on 20 to 60 seconds a turn.",
  wanderer: "You explore: tap toward the screen's edges to find new land and water, and come back to where she started now and then. Use the switch at least twice when the forest seems to want rain or sun, and give the weather back to itself after a while. Let the clock run on 20 to 60 seconds a turn.",
};

// Where the player's own hand is, for its brief.
const HAND = "packages/tablet/play-turn.ts";

export function playerBrief({ way }: Play, folder: string, minutes: number, hand = HAND): string {
  return `# Play this game

It is a cozy game for a very small child: a girl lives in a little forest. You see one picture of the screen at a time, ${WIDTH} wide and ${HEIGHT} high,
decide what to do from what you see, and the clock runs on fast to the next picture. Nothing in the game is told in words.

- A tap anywhere in the forest calls the girl there, in her own time. Left alone she does things by herself.
- The picture in the top-left corner is a switch for the weather: each press goes on to the next of rain kept on, sun kept on, and weather that comes and goes by itself.
- While two dark bars close in, a little scene plays by itself and most taps do nothing.
- A day in the forest lasts ten minutes: some ${Math.round(DAY_SECONDS / 60)} of day, ${Math.round(DUSK_SECONDS / 60)} of dusk and a very short night.

**How you play.** ${HOW[way]}

**Your hand.** Each turn is one command. It ends by naming the next picture: open it with your Read tool and look at it before the next turn.

    node ${hand} ${folder} watch <seconds> "<what you see, and why you do this>"
    node ${hand} ${folder} tap <x> <y> <seconds> "<what you see, and why you do this>"
    node ${hand} ${folder} switch <seconds> "<what you see, and why you do this>"

Seconds are the game's, ${TURN_LEAST} to ${TURN_MOST}. The first picture is ${folder}/look-000.jpg. Play till the command says the play is over, at ${minutes} minutes of the game.
Choose every turn yourself from the picture before it: never write a loop or a script that plays, and never read the game's code or anything outside ${folder}.
In the few words of each turn say plainly what is on the screen, good or odd. When the play is over, answer with three or four sentences on how the forest changed.
`;
}

// What the judge is always asked. The keys of lines 1 to 7 are the list's, in its order.
export const QUESTIONS: readonly { readonly key: string; readonly asks: string }[] = [
  { key: "flowers", asks: "Line 1: do flowers stand in clumps and drifts, with leaves round them and heights mixed, and none alone?" },
  { key: "flower-places", asks: "Line 1: are they thickest where light and water are (clearings, the wood's edge, by water), and sparse under dense trees?" },
  { key: "shade", asks: "Line 2: under the trees, is the grass shorter and thinner, with ferns and other shade plants in its place?" },
  { key: "water-edge", asks: "Line 3: is the greenest, tallest growth a belt along ponds and slow banks, thinning within a few steps?" },
  { key: "undergrowth", asks: "Line 4: do bushes and ferns stand in thickets, bushes at the wood's edge and ferns under the trees?" },
  { key: "clearings", asks: "Line 5: do clearings fill in from their edges, with young trees in loose groups near their parents?" },
  { key: "grass", asks: "Line 6: does grass thin and green slowly, in patches, shortening and paling before any earth shows? Judge patches and dry spells, not the drawing of its tufts." },
  { key: "flood", asks: "Line 7: after high water, is there mud, then green from the edges and the damp ground, then flowers, then bushes, the trees standing through it?" },
  { key: "spread", asks: "All the lines: over the days, do plants spread as real ones do, near their own kind and outward, rather than popping up anywhere?" },
  { key: "sound", asks: "Is the sound sparse and quiet, with long silences and nothing sudden? You cannot listen: judge the reading of each recording, and name the recording." },
  { key: "animals", asks: "Do animals come to her in gradual steps over the days, first wary, then nearer, never all at once?" },
];
const VERDICTS = ["MEETS", "FALLS SHORT", "NOT SEEN"] as const;
const UNBUILT = "NOT BUILT YET";

// The first section of the arc's list: what a real forest does, without what its writer found wrong with the game.
export function firstSection(findings: string): string {
  const section = findings.split(/^## /m).find((part) => part.startsWith("What a real forest does"));
  if (section === undefined) throw new Error("the list has no section on what a real forest does");
  return `## ${section.trim()}`;
}

export function judgeBrief(list: string, plays: readonly Play[], minutes: number, animals: boolean): string {
  return `# Judge whether this forest looks and grows like a real one

You have fresh eyes: you neither built this game nor played it. It is a cozy game for a very small child, in which a girl lives in a little forest.
Others played ${plays.length === 1 ? "a forest" : `${plays.length} forests`} for ${minutes} minutes of the game each, some three days. Judge from this folder alone; never read the game's code, its plans or an earlier judgement.

**What is here**, for each of ${plays.map(({ name }) => name).join(", ")}:
- \`<play>-place-<water|trees|open>-<minute>.jpg\`: the same three places again and again, all lit as at noon. Open every one of them.
- \`<play>-look-<number>-<minute>m<second>.jpg\`: what the player saw, turn by turn. Open as many as an answer needs, neighbours in time above all when you judge how something changes.
- \`<play>-counts.txt\`: how much grew at each of those places, minute by minute, and the weather.
- \`<play>-sound.webm\` and its reading \`<play>-sound.txt\`: some minutes of the forest in real time, at the end of the play; the last of them in rain.
- \`balance.txt\`: the forest left alone in sped-up long runs, to read beside the pictures.

${list}

**Rules.**
- Never fail the game for looking stylised or unlike a photo, nor for an unreal pace, day length or size of things: there fun wins. Judge how plants look, group and spread.
- Leave out line 8: it is not asked.
- You may look up a few photos of real forests, as a guide to how plants grow and group. Link them, never save them, and say whether you saw the photo or only read its page.
- Answer from the pictures. The counts and the long runs may support an answer, not stand in for one. If the pictures disagree, say so.

**Write \`judgement.md\` in this folder**: first this table, a row for every question in this order, its first cell the key alone.

| question | verdict | answer | pictures |
|---|---|---|---|

- The verdict is one of ${VERDICTS.join(", ")}. NOT SEEN is for what no picture could show; say what was missing.
- The answer is one to three plain sentences.
- The pictures are the names of the files that show it, separated by commas: at least one, from each size where both were played.
${animals ? "" : `- For \`animals\` the verdict is ${UNBUILT} whatever you see, for that work is still being done; say in its answer what you saw.\n`}
${QUESTIONS.map(({ key, asks }) => `- \`${key}\`: ${asks}`).join("\n")}

After the table: **What falls short, worst first**, each with its best picture and what a real forest would show there; then **What is already right**; then anything else odd you saw, in a few lines.
`;
}

// What is wrong with a judgement: a question with no answer, a verdict that is none, or an answer whose pictures are not there.
export function checkJudgement(judgement: string, files: ReadonlySet<string>, animals: boolean): string[] {
  const rows = new Map(judgement.split("\n").filter((line) => line.trim().startsWith("|")).map((line) => {
    const cells = line.trim().split("|").slice(1, -1).map((cell) => cell.trim());
    return [(cells[0] ?? "").replace(/[`*]/g, ""), cells] as const;
  }));
  const wrong: string[] = [];
  for (const { key } of QUESTIONS) {
    const cells = rows.get(key);
    if (cells === undefined) {
      wrong.push(`${key}: no answer`);
      continue;
    }
    const verdict = (cells[1] ?? "").replace(/[`*]/g, "").trim();
    const may: readonly string[] = key === "animals" && !animals ? [UNBUILT] : VERDICTS;
    if (!may.includes(verdict)) wrong.push(`${key}: the verdict is "${verdict}", not ${may.join(", ")}`);
    const named = (cells[3] ?? "").match(/[\w-]+\.(?:jpg|webm)/g) ?? [];
    if (named.length === 0 && verdict !== "NOT SEEN") wrong.push(`${key}: names no picture`);
    for (const file of named) if (!files.has(file)) wrong.push(`${key}: ${file} is not in the folder`);
  }
  return wrong;
}

// Under this nothing is heard (dBFS), as seen-sound.ts has it.
const SILENT_DB = -75;
const decibels = (level: number): number => (level > 0 ? 20 * Math.log10(level) : -Infinity);
const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

// A recording told in words: each tenth of a second's level (RMS) of the whole mix and of each lasting voice, and how many times each short sound came.
export function sayHeard(tenths: readonly Readonly<Record<string, number>>[], shots: Readonly<Record<string, number>>): string {
  const loud = (level: number | undefined): boolean => decibels(level ?? 0) >= SILENT_DB;
  let [silent, quiet, longest, peak] = [0, 0, 0, 0];
  const stretches: { from: number; to: number; level: number; parts: Set<string> }[] = [];
  tenths.forEach((at, k) => {
    peak = Math.max(peak, at["mix"] ?? 0);
    if (!loud(at["mix"])) {
      silent += 1;
      longest = Math.max(longest, (quiet += 1));
      return;
    }
    // A gap under a second is the same stretch.
    let last = stretches.at(-1);
    if (last === undefined || quiet >= 10) stretches.push((last = { from: k, to: k, level: 0, parts: new Set() }));
    quiet = 0;
    last.to = k + 1;
    last.level = Math.max(last.level, at["mix"] ?? 0);
    for (const [part, level] of Object.entries(at)) if (part !== "mix" && loud(level)) last.parts.add(part);
  });
  return [
    `silent for ${Math.round((100 * silent) / Math.max(1, tenths.length))}% of ${Math.round(tenths.length / 10)} seconds; longest quiet ${Math.round(longest / 10)} seconds; loudest ${peak > 0 ? `${Math.round(decibels(peak))} dB` : "nothing"} (full scale is 0; silent is under ${SILENT_DB})`,
    `short sounds begun: ${Object.entries(shots).map(([part, times]) => `${part} ${times}`).join(", ")}`,
    "",
    "heard, from when to when, and how loud at the most:",
    ...stretches.map(({ from, to, level, parts }) => `  ${clock(from / 10)} to ${clock(to / 10)}  ${[...parts].join(" and ") || "a short sound"}  ${Math.round(decibels(level))} dB`),
  ].join("\n");
}
