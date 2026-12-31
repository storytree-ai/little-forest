import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { type Outcome, RUNS } from "./balance-runs.ts";

// `pnpm balance`: the forest's long runs (balance-runs.ts), each in a thread of its own, a few at once, and what they came to as a
// table. It fails if any did not lead where nature would. A check of its own, apart from `pnpm test`, for it takes a minute or more.
// `pnpm balance "sun kept on:7"` runs one.
const AT_ONCE = Math.min(4, availableParallelism());

if (!isMainThread) {
  const { name, seed } = workerData as { name: string; seed: number };
  parentPort!.postMessage(RUNS.find((run) => run.name === name)!.run(seed));
} else {
  const wanted = process.argv.slice(2);
  const all = RUNS.flatMap(({ name, seeds }) => seeds.map((seed) => ({ name, seed })));
  const runs = all.filter(({ name, seed }) => wanted.length === 0 || wanted.includes(name) || wanted.includes(`${name}:${seed}`));
  if (runs.length === 0) throw new Error(`no such run: ${wanted.join(", ")}`);
  const outcomes: Outcome[] = [];
  const next = runs.entries();
  const work = async (): Promise<void> => {
    for (const [k, run] of next) {
      outcomes[k] = await new Promise((done, fail) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: run });
        worker.once("message", done);
        worker.once("error", fail);
      });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  console.log("| run | seed | what came of it | |\n|---|---|---|---|");
  runs.forEach(({ name, seed }, k) => console.log(`| ${name} | ${seed} | ${outcomes[k]!.saw} | ${outcomes[k]!.wrong.length === 0 ? "as it should" : `**not so: ${outcomes[k]!.wrong.join("; ")}**`} |`));
  if (outcomes.some(({ wrong }) => wrong.length > 0)) process.exitCode = 1;
}
