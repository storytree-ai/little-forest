// What it is for on the screen: contract_28e15a7a25ce (docs/screen-language.md, ADR-0058).
import { FRAME_BUDGET_MS, type FrameReading } from "./frame-stats.ts";

// The parent's performance overlay: a small panel of numbers in a corner, only on a page opened with ?perf, so Mick
// can read the frame rate on her tablet. The game she plays never shows it.
export function wantsPerf(query: URLSearchParams): boolean {
  return query.has("perf");
}

export interface PerfCounts {
  readonly animals: number;
  readonly plants: number;
}

export interface PerfSetting {
  // The frame cap in force, if any, and the drawing buffer's size in pixels.
  readonly cap?: number;
  readonly pixels: readonly [number, number];
}

// The overlay's lines: the rate and frame times, the main thread's work, the meadow's tick rate, and what is on screen.
export function perfLines(reading: FrameReading, counts: PerfCounts, setting: PerfSetting): string[] {
  const ms = (value: number): string => value.toFixed(1);
  return [
    `${reading.fps.toFixed(1)} fps  p95 ${ms(reading.p95)} ms`,
    `frame p50 ${ms(reading.p50)} / p95 ${ms(reading.p95)} / p99 ${ms(reading.p99)} ms`,
    `over ${FRAME_BUDGET_MS} ms: ${reading.over} of ${reading.frames}`,
    `work ${ms(reading.workMean)} / p95 ${ms(reading.workP95)} ms`,
    `${reading.ticksPerSecond.toFixed(1)} ticks/s`,
    `${counts.animals} animals, ${counts.plants} plants`,
    `${setting.pixels[0]}x${setting.pixels[1]} px, ${setting.cap === undefined ? "uncapped" : `capped at ${setting.cap} fps`}`,
  ];
}

export interface PerfOverlay {
  show(lines: readonly string[]): void;
}

// A small, dim panel in the top-right corner (the weather controls hold the top-left) that a tap passes through.
export function mountPerfOverlay(parent: HTMLElement): PerfOverlay {
  const panel = document.createElement("pre");
  panel.style.cssText =
    "position:fixed;right:6px;top:6px;margin:0;padding:6px 8px;font:12px/1.35 ui-monospace,monospace;color:#fff;background:rgba(0,0,0,0.55);border-radius:6px;pointer-events:none;z-index:10;";
  parent.append(panel);
  return {
    show(lines) {
      panel.textContent = lines.join("\n");
    },
  };
}
