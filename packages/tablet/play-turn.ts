// The player's hand in a play-test an agent drives (capture-forest-play.ts): takes one turn in the forest whose folder is named, waits while the
// clock runs on, and says which picture to look at next.
//
//   node packages/tablet/play-turn.ts <folder> watch <seconds> "<what you see and why>"
//   node packages/tablet/play-turn.ts <folder> tap <x> <y> <seconds> "<what you see and why>"
//   node packages/tablet/play-turn.ts <folder> switch <seconds> "<what you see and why>"
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";

import { readTurn } from "./src/forest-play.ts";

const [folder = "", ...words] = process.argv.slice(2);
const stop = (why: string): never => {
  console.error(why);
  process.exit(1);
};
if (!existsSync(path.join(folder, "look-000.jpg"))) stop(`no forest is open in ${folder || "(no folder)"}`);
if (existsSync(path.join(folder, "over.txt"))) stop("The play is over.");
let turn;
try {
  turn = readTurn(words);
} catch (error) {
  stop(`Not taken: ${(error as Error).message}.`);
}
const number = readdirSync(folder).filter((name) => /^turn-\d+\.json$/.test(name)).length + 1;
const [asked, answered] = [path.join(folder, `turn-${number}.json`), path.join(folder, `answer-${number}.txt`)];
if (number > 1 && !existsSync(path.join(folder, `answer-${number - 1}.txt`))) stop("The last turn is still running: one at a time.");
writeFileSync(`${asked}.part`, JSON.stringify(turn));
renameSync(`${asked}.part`, asked);
const until = Date.now() + 110_000;
while (!existsSync(answered)) {
  if (Date.now() > until) stop("The forest did not answer: it may have been closed.");
  await wait(100);
}
console.log(readFileSync(answered, "utf8"));
