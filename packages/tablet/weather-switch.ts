import type { Page } from "playwright";

import { REPEAT_MS } from "@little-forest/hands/taps";
import type { Meadow } from "@little-forest/meadow/meadow";

// What her weather switch is keeping on, or "auto" while the weather comes and goes by itself: what its picture shows.
export const kept = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const { meadow } = (window as unknown as { littleForest: { meadow: Meadow } }).littleForest;
    return meadow.weatherHeld ? meadow.weather : "auto";
  });

// For the picture checks: taps her switch round, from whatever it is keeping, till it keeps this weather on. It goes round
// three ways (ADR-0051 D9): the weather's own, rain kept on, sun kept on. `tap` is one tap on it. Each waits
// till it is no repeat of the last, which the game drops (taps.ts). Throws if a tap does not turn it to the next of them.
export async function keep(page: Page, weather: "rain" | "clear", tap: () => Promise<void>): Promise<void> {
  const round = ["auto", "rain", "clear"];
  for (let now = await kept(page); now !== weather; ) {
    const next = round[(round.indexOf(now) + 1) % round.length]!;
    await page.waitForTimeout(REPEAT_MS + 100);
    await tap();
    await page.waitForFunction(
      (wanted) => {
        const { meadow } = (window as unknown as { littleForest: { meadow: Meadow } }).littleForest;
        return (meadow.weatherHeld ? meadow.weather : "auto") === wanted;
      },
      next,
      { timeout: 5000 },
    );
    now = next;
  }
}
