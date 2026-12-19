import { TAP_SLOP_PX } from "./taps.ts";

// The controls: picture buttons side by side flush into the top-left corner of the screen (never the bottom, where her
// wrists rest): the weather, rain and sun, and beside them water. A tap on rain or sun brings that weather to the whole
// forest; a tap on water readies her next tap to make water (play.ts); a tap anywhere else plants, so there is no tool
// to hold and nothing to go back to. Buttons run to the very edges, so a near miss
// into the gutter still hits (children miss targets set in from the edge twice as often, nearly all into the gutter:
// Anthony et al.). Nothing on them is ever read: they are all pictures, drawn by look-and-sound.

export type Choice = "rain" | "sun";
export const WEATHERS: readonly Choice[] = ["rain", "sun"];
export type Control = Choice | "water";
export const CONTROLS: readonly Control[] = [...WEATHERS, "water"];

// TAP_SLOP_PX is about 10 mm on her tablet: each button is about 2.5 cm square, over the 2 cm a small finger needs.
export const BUTTON_PX = Math.round(TAP_SLOP_PX * 2.5);
// A tap this far below or beside the controls still counts as the nearest button: about 5 mm.
export const TRAY_REACH_PX = Math.round(TAP_SLOP_PX / 2);

export interface TrayButton {
  control: Control;
  // Its square on the screen, in CSS px from the top left.
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Tray {
  // Lays the buttons out for a screen this size, and keeps the layout for hit().
  layout(width: number, height: number): TrayButton[];
  // The control a tap at (x, y) chooses, or undefined for the forest.
  hit(x: number, y: number): Control | undefined;
}

export function createTray(): Tray {
  let buttons: TrayButton[] = [];

  return {
    layout() {
      buttons = CONTROLS.map((control, k) => ({ control, x: k * BUTTON_PX, y: 0, width: BUTTON_PX, height: BUTTON_PX }));
      return buttons.map((button) => ({ ...button }));
    },
    hit(x, y) {
      const last = buttons.at(-1);
      if (last === undefined) return undefined;
      if (x >= last.x + last.width + TRAY_REACH_PX || y >= last.height + TRAY_REACH_PX) return undefined;
      const k = Math.min(buttons.length - 1, Math.max(0, Math.floor(x / BUTTON_PX)));
      return buttons[k]!.control;
    },
  };
}

// What her tap meant: on a control, it is that control's and does nothing else; anywhere else, it is the forest's.
export function trayFirst(
  tray: Tray,
  weather: (chosen: Control, time: number) => void,
  elsewhere: (x: number, y: number) => void,
): (x: number, y: number, time: number) => void {
  return (x, y, time) => {
    const button = tray.hit(x, y);
    if (button !== undefined) return weather(button, time);
    elsewhere(x, y);
  };
}
