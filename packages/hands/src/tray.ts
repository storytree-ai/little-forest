import { TAP_SLOP_PX } from "./taps.ts";

// The tray for play together: three picture buttons, seed, rain and sun, stacked flush against the right edge of the
// screen (never the bottom, where her wrists rest). Buttons run to the very edge, so a near miss into the gutter still
// hits (children miss targets set in from the edge twice as often, nearly all into the gutter: Anthony et al.). Seed
// is chosen until she picks another, and a chosen tool goes back to seed after a while idle, so a stray tap later
// plants rather than floods. Nothing on it is ever read: it is all pictures, drawn by look-and-sound.

export type Tool = "seed" | "rain" | "sun";
export const TOOLS: readonly Tool[] = ["seed", "rain", "sun"];

// TAP_SLOP_PX is about 10 mm on her tablet: each button is about 2.5 cm square, over the 2 cm a small finger needs.
export const BUTTON_PX = Math.round(TAP_SLOP_PX * 2.5);
// A tap this far inside the tray's inner edge, or above or below it, still counts as the nearest button: about 5 mm.
export const TRAY_REACH_PX = Math.round(TAP_SLOP_PX / 2);
// A chosen tool goes back to seed after this long without a tap of hers.
export const TOOL_IDLE_MS = 10_000;

export interface TrayButton {
  tool: Tool;
  // Its square on the screen, in CSS px from the top left.
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Tray {
  // Lays the buttons out for a screen this size, and keeps the layout for hit().
  layout(width: number, height: number): TrayButton[];
  // The button a tap at (x, y) means, or undefined for the meadow.
  hit(x: number, y: number): Tool | undefined;
  choose(tool: Tool, time: number): void;
  // She used the chosen tool on the meadow: it stays chosen a while longer.
  used(time: number): void;
  // The tool a tap at this time acts with.
  tool(time: number): Tool;
}

export function createTray(): Tray {
  let buttons: TrayButton[] = [];
  let chosen: Tool = "seed";
  let lastTouched = -Infinity;

  return {
    layout(width, height) {
      // Centred on the screen's height, but never down into the strip where her wrists rest.
      const top = Math.max(0, Math.min((height - BUTTON_PX * TOOLS.length) / 2, height * 0.9 - BUTTON_PX * TOOLS.length));
      buttons = TOOLS.map((tool, k) => ({ tool, x: width - BUTTON_PX, y: top + k * BUTTON_PX, width: BUTTON_PX, height: BUTTON_PX }));
      return buttons.map((button) => ({ ...button }));
    },
    hit(x, y) {
      const first = buttons[0];
      const last = buttons.at(-1);
      if (first === undefined || last === undefined) return undefined;
      if (x < first.x - TRAY_REACH_PX || y < first.y - TRAY_REACH_PX || y >= last.y + last.height + TRAY_REACH_PX) return undefined;
      const k = Math.min(buttons.length - 1, Math.max(0, Math.floor((y - first.y) / BUTTON_PX)));
      return buttons[k]!.tool;
    },
    choose(tool, time) {
      chosen = tool;
      lastTouched = time;
    },
    used(time) {
      lastTouched = time;
    },
    tool(time) {
      return time - lastTouched < TOOL_IDLE_MS ? chosen : "seed";
    },
  };
}

// What her tap meant: on the tray, it chooses a tool there and does nothing else; anywhere else, the chosen tool acts
// where she tapped.
export function trayFirst(tray: Tray, elsewhere: (x: number, y: number, tool: Tool) => void): (x: number, y: number, time: number) => void {
  return (x, y, time) => {
    const button = tray.hit(x, y);
    if (button !== undefined) return tray.choose(button, time);
    const tool = tray.tool(time);
    tray.used(time);
    elsewhere(x, y, tool);
  };
}
