// How much slower this machine is just now than the one the speed tests' bounds were set on, for those tests to allow for.
// Processor time leaves out waiting for a turn, but not a slow machine, or one whose cores and memory are shared: a busy
// CI runner has taken over four times as long for the same ticks.
//
// The yardstick is a fixed piece of work of the tick's own kind: many layers of land, cell by cell, clamped and branched.
// That is what makes it slow down as the tick does (a plain loop over one layer hardly slows at all): as a loaded machine
// took a minute of forest from 290 ms to 550, it stayed at about eight yardsticks. It uses nothing of the meadow's, so a
// tick made dearer never makes the yardstick longer.

const SIDE = 240;
const CELLS = SIDE * SIDE;
/** What the yardstick takes on the machine the bounds were set on, with little else running. */
const ALONE_MS = 37;

const layer = (): Float32Array => new Float32Array(CELLS).fill(0.5);
const [grass, water, sun, rest, worn, mud, green, dry] = [layer(), layer(), layer(), layer(), layer(), layer(), layer(), layer()];
const kind = Uint8Array.from({ length: CELLS }, (_, cell) => Math.imul(cell, 2654435761) >>> 28);

function work(): void {
  for (let pass = 0; pass < 60; pass += 1) {
    for (let c = SIDE; c < CELLS - SIDE; c += 1) {
      const wet = water[c]!;
      const lit = sun[c]!;
      const round = (water[c - 1]! + water[c + 1]! + water[c - SIDE]! + water[c + SIDE]!) * 0.25;
      const fit = Math.max(0, 1 - Math.abs(wet - 0.5) * 2) * Math.min(1, lit + 0.3);
      grass[c] = Math.min(1, Math.max(0.02, grass[c]! + grass[c]! * (fit - grass[c]!) * 0.01));
      water[c] = wet + (round - wet) * 0.05 + (rest[c]! - wet) * 0.001;
      if (kind[c]! > 11) worn[c] = Math.min(1, worn[c]! + 0.01 * lit);
      else worn[c] = worn[c]! * 0.99;
      mud[c] = mud[c]! + (worn[c]! - mud[c]!) * 0.02;
      if (kind[c] === 3) green[c] = Math.exp(-dry[c]! * wet);
    }
  }
}

/** This thread's own processor time for `run`, in ms. */
export function processorMs(run: () => void): number {
  const before = process.threadCpuUsage();
  run();
  const { user, system } = process.threadCpuUsage(before);
  return (user + system) / 1000;
}

/** Measure in among the work being timed, so both meet the same machine. `slowness` is 1 at the least: no bound tightens. */
export function createYardstick(): { measure(): void; slowness(): number } {
  // The first runs pay for compiling it.
  work();
  work();
  let fastest = Infinity;
  return {
    measure: () => void (fastest = Math.min(fastest, processorMs(work))),
    slowness: () => {
      if (fastest === Infinity) throw new Error("the yardstick was never measured");
      return Math.max(1, fastest / ALONE_MS);
    },
  };
}
