import type { Page } from "playwright";

// For the long captures: lets the page's game run on without drawing. Call it before the page is opened. While the page's `blind` is true
// every frame does all it does but the graphics card's own work, so a play runs many times faster; and once its `held` is true the
// game's own frames stop, and only what a capture runs itself is drawn.
export const mayRunBlind = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    const held = window as unknown as { held?: boolean; blind?: boolean };
    const next = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) => next((now) => (held.held === true ? undefined : draw(now)));
    const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...given: unknown[]) => void>;
    for (const call of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const real = gl[call]!;
      gl[call] = function (...given) {
        if (held.blind !== true) real.apply(this, given);
      };
    }
  });
