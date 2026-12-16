// The frame budget the research pass set for the tablet: 30 fps, the 95th-percentile frame at or under 33.4 ms.
export const FRAME_BUDGET_MS = 33.4;

export interface FrameReading {
  // How many frames the reading is over, and the rate they came at.
  readonly frames: number;
  readonly fps: number;
  // Frame times (from one frame drawn to the next) at the 50th, 95th and 99th percentiles, in ms, and how many went
  // over the budget.
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly over: number;
  // The main thread's work per frame (the meadow's ticks and the drawing's submission), mean and 95th percentile, ms.
  readonly workMean: number;
  readonly workP95: number;
  // The meadow's ticks a second over the same frames: its own fixed rate, whatever the frame rate.
  readonly ticksPerSecond: number;
}

export interface FrameStats {
  // One frame drawn: the ms since the last, the ms of work it took, and how many ticks the meadow ran in it.
  record(intervalMs: number, workMs: number, ticks: number): void;
  reading(): FrameReading;
  reset(): void;
}

// Keeps the last `keep` frames (ten seconds at 60 fps by default) in typed arrays, so recording costs nothing a frame.
export function createFrameStats(keep = 600): FrameStats {
  const intervals = new Float64Array(keep);
  const work = new Float64Array(keep);
  const ticked = new Uint16Array(keep);
  let next = 0;
  let held = 0;
  return {
    record(intervalMs, workMs, ticks) {
      intervals[next] = intervalMs;
      work[next] = workMs;
      ticked[next] = ticks;
      next = (next + 1) % keep;
      held = Math.min(keep, held + 1);
    },
    reading() {
      const times = intervals.slice(0, held).sort();
      const works = work.slice(0, held).sort();
      let seconds = 0;
      let ticks = 0;
      let worked = 0;
      let over = 0;
      for (let frame = 0; frame < held; frame += 1) {
        seconds += intervals[frame]! / 1000;
        ticks += ticked[frame]!;
        worked += work[frame]!;
        if (intervals[frame]! > FRAME_BUDGET_MS) over += 1;
      }
      return {
        frames: held,
        fps: seconds > 0 ? held / seconds : 0,
        p50: percentile(times, 0.5),
        p95: percentile(times, 0.95),
        p99: percentile(times, 0.99),
        over,
        workMean: held > 0 ? worked / held : 0,
        workP95: percentile(works, 0.95),
        ticksPerSecond: seconds > 0 ? ticks / seconds : 0,
      };
    },
    reset() {
      next = 0;
      held = 0;
    },
  };
}

// The nearest-rank percentile of sorted values (as the spike's harness read them), 0 for none.
function percentile(sorted: Float64Array, p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]!;
}
