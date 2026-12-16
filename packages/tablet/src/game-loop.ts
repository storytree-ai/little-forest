import type { Clock } from "@little-forest/meadow/clock";

// What the loop needs of the page: its animation frames and whether it is showing (in the browser, window and
// document together; in a test, a page the test drives).
export interface FramePage {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  requestAnimationFrame(callback: (time: number) => void): number;
  cancelAnimationFrame(handle: number): void;
}

export interface LoopOptions {
  // The most frames a second to draw (a tablet's battery and warmth): a frame that comes sooner is skipped, and the
  // meadow's clock counts its time on the next one drawn. Undefined draws every frame.
  fps?: number;
}

// How early a frame may come and still be drawn under a cap, as a share of the capped frame time: enough for a
// screen's jitter, too little to let a 120 Hz screen draw at 40.
const CAP_SLACK = 1 / 6;

// Drives the meadow's clock and the drawing from animation frames (each drawn with the fraction of a tick it is past,
// and the frame's own timestamp). The forest pauses when the page is hidden: no
// ticks while hidden, none made up on return (no offline progress), and the first frame back counts no time, so
// nothing jumps. Whatever else must pause with it (the sound) is told when the page hides or shows.
export function startGameLoop(page: FramePage, clock: Clock, draw: (alpha: number, time: number) => void, hidden: (hidden: boolean) => void = () => {}, { fps }: LoopOptions = {}): void {
  let pending: number | undefined;
  let last: number | undefined;
  const soonest = fps === undefined ? 0 : (1000 / fps) * (1 - CAP_SLACK);

  function frame(time: number): void {
    pending = undefined;
    if (page.visibilityState === "hidden") return;
    if (last !== undefined && time - last < soonest) {
      pending = page.requestAnimationFrame(frame);
      return;
    }
    const seconds = last === undefined ? 0 : (time - last) / 1000;
    last = time;
    draw(clock.advance(seconds), time);
    pending = page.requestAnimationFrame(frame);
  }

  function resume(): void {
    if (pending === undefined && page.visibilityState !== "hidden") pending = page.requestAnimationFrame(frame);
  }

  page.addEventListener("visibilitychange", () => {
    hidden(page.visibilityState === "hidden");
    if (page.visibilityState !== "hidden") return resume();
    if (pending !== undefined) page.cancelAnimationFrame(pending);
    pending = undefined;
    last = undefined;
  });
  if (page.visibilityState === "hidden") hidden(true);
  resume();
}
