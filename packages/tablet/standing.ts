import type { Page } from "playwright";

import type { Play } from "@little-forest/hands/play";
import type { Spirit } from "@little-forest/hands/spirit";

// For the picture checks: waits, in the game's own time, till she has walked where she was sent, stood still there, danced
// her greening dance and greened the ground for this many seconds (ADR-0046 D4). `sent` first gives a tap time to reach her; she
// sets off only once she has noticed it (ADR-0051 D2), and till then she still greens where she stood before.
export async function stood(page: Page, seconds = 2, sent = 200): Promise<void> {
  await page.waitForTimeout(sent);
  await page.waitForFunction(
    (least) => {
      const { play, spirit } = (window as unknown as { littleForest: { play: Play; spirit: Spirit } }).littleForest;
      return !play.called && (play.greening ?? -1) >= least && spirit.dance === undefined;
    },
    seconds,
    { timeout: 60_000 },
  );
}
