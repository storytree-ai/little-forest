// What it is for on the screen: contract_1f5b2249d222 (docs/screen-language.md, ADR-0058).
import { TAP_SLOP_PX } from "./taps.ts";
import { BUTTON_PX } from "./tray.ts";

// Starting over, when the meadow has collapsed: dusk has fallen, the meadow rests, and one picture shows in the middle
// of the screen, a seed in an open hand, that starts a fresh meadow when she taps it, like building a Lego tower again.
// Nothing scolds her: no cross, no red, no sound of failing. While the meadow rests the picture is the one thing a tap
// does; any other tap does nothing at all.

// Its square on the screen, in CSS px from the top left.
export interface StartOverButton {
  x: number;
  y: number;
  size: number;
}

// A near miss this far off the picture's edge still counts: about 5 mm.
export const START_OVER_REACH_PX = Math.round(TAP_SLOP_PX / 2);

// Big (about a third of the screen's short side, never under two tray buttons), centred across and a little above the
// middle, well clear of the weather controls in the top-left corner and the strip at the bottom.
export function startOverButton(width: number, height: number): StartOverButton {
  const size = Math.round(Math.max(2 * BUTTON_PX, Math.min(width, height) * 0.32));
  return { x: width / 2 - size / 2, y: height * 0.45 - size / 2, size };
}

// What her tap meant: while the meadow rests, the picture starts over and anything else does nothing; otherwise the tap
// plays on as ever.
export function startOverFirst(
  resting: () => boolean,
  button: () => StartOverButton,
  startOver: () => void,
  elsewhere: (x: number, y: number, time: number) => void,
): (x: number, y: number, time: number) => void {
  return (x, y, time) => {
    if (!resting()) return elsewhere(x, y, time);
    const { x: left, y: top, size } = button();
    if (Math.hypot(x - (left + size / 2), y - (top + size / 2)) <= size / 2 + START_OVER_REACH_PX) startOver();
  };
}

// A seed with its first two leaves, held in an open, cupped hand, on a soft warm disc that glows in the dusk.
export function startOverPicture(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">${[
    `<circle cx="50" cy="50" r="48" fill="#fff3c9"/>`,
    `<circle cx="50" cy="50" r="48" fill="none" stroke="#ffd23f" stroke-width="3"/>`,
    // The thumb, then the cupped palm, then the fingertips along its far rim.
    `<ellipse cx="21" cy="55" rx="7" ry="12" transform="rotate(-28 21 55)" fill="#e8b48c"/>`,
    `<path d="M14 60 C18 88 82 88 88 58 C72 68 30 68 14 60 Z" fill="#f2c6a0"/>`,
    `<path d="M24 74 C40 82 62 82 76 72" stroke="#e0a982" stroke-width="2.5" stroke-linecap="round" fill="none"/>`,
    ...[
      [64, 61, -10],
      [72, 58, -18],
      [80, 54, -26],
      [87, 49, -34],
    ].map(([x, y, turn]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="8" transform="rotate(${turn} ${x} ${y})" fill="#f2c6a0"/>`),
    // The seed in the palm, and its sprout.
    `<ellipse cx="47" cy="62" rx="9" ry="6.5" fill="#9a6a3d"/>`,
    `<path d="M47 58 C47 50 47 44 47 38" stroke="#4f8f2f" stroke-width="4" stroke-linecap="round" fill="none"/>`,
    `<path d="M47 46 C37 46 31 39 31 31 C40 31 47 37 47 46 Z" fill="#7cbc45"/>`,
    `<path d="M47 41 C56 41 63 34 63 25 C54 25 47 32 47 41 Z" fill="#8fc653"/>`,
  ].join("")}</svg>`;
}
