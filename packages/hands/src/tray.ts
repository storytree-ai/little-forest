// What it is for on the screen: contract_a8cbe313e925 (docs/screen-language.md, ADR-0058).
import { TAP_SLOP_PX } from "./taps.ts";

// Her one control besides her taps on the forest: the weather, a picture button flush into the top-left corner, cycling
// through held rain, held sun and the weather's own ways over the whole map (ADR-0051 D9). A tap on the forest walks the
// there, and where she stands still the ground greens (ADR-0046 D4), so there is nothing to choose: no action panel, no
// greening, no digging or raising of the land (ADR-0043 D1), nor any flowers button (ADR-0039). The button runs to the very
// corner, never the bottom, where her wrists rest, so a near miss into the gutter still hits (children miss targets set in
// from the edge twice as often, nearly all into the gutter: Anthony et al.). Nothing on it is ever read: it is a picture,
// drawn by look-and-sound.

export type Control = "weather";
export const CONTROLS: readonly Control[] = ["weather"];

// TAP_SLOP_PX is about 10 mm on her tablet: each button is about 2.5 cm square, over the 2 cm a small finger needs.
export const BUTTON_PX = Math.round(TAP_SLOP_PX * 2.5);
// A tap this far below or beside a control still counts as its button: about 5 mm.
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
      buttons = [{ control: "weather", x: 0, y: 0, width: BUTTON_PX, height: BUTTON_PX }];
      return buttons.map((button) => ({ ...button }));
    },
    hit: (x, y) => buttons.find((button) => x < button.x + button.width + TRAY_REACH_PX && y < button.y + button.height + TRAY_REACH_PX)?.control,
  };
}

// What her tap meant: on a control, it is that control's and does nothing else; anywhere else, it is the forest's.
export function trayFirst(
  tray: Tray,
  control: (chosen: Control, time: number) => void,
  elsewhere: (x: number, y: number) => void,
): (x: number, y: number, time: number) => void {
  return (x, y, time) => {
    const button = tray.hit(x, y);
    if (button !== undefined) return control(button, time);
    elsewhere(x, y);
  };
}
