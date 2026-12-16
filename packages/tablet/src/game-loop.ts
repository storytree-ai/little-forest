import type { Clock } from "@little-forest/meadow/clock";

// What the loop needs of the page: its animation frames and whether it is showing (in the browser, window and
// document together; in a test, a page the test drives).
export interface FramePage {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  requestAnimationFrame(callback: (time: number) => void): number;
  cancelAnimationFrame(handle: number): void;
}

// Drives the meadow's clock and the drawing from animation frames. The forest pauses when the page is hidden: no
// ticks while hidden, none made up on return (no offline progress), and the first frame back counts no time, so
// nothing jumps. Whatever else must pause with it (the sound) is told when the page hides or shows.
export function startGameLoop(page: FramePage, clock: Clock, draw: (alpha: number) => void, hidden: (hidden: boolean) => void = () => {}): void {
  let pending: number | undefined;
  let last: number | undefined;

  function frame(time: number): void {
    pending = undefined;
    if (page.visibilityState === "hidden") return;
    const seconds = last === undefined ? 0 : (time - last) / 1000;
    last = time;
    draw(clock.advance(seconds));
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
