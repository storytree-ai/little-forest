import { TAP_SLOP_PX } from "./taps.ts";

// The controls, picture buttons along the screen's edges (never the bottom, where her wrists rest). The weather is
// one button, rain, flush into the top-left corner: a tap on it has her dance for rain, near where she is (ADR-0040 D2); it is
// sunny wherever it is not raining, with no button for that (ADR-0041 D4). Her actions, walk and green, stand one above the next flush against the right-hand edge,
// about halfway down it (ADR-0038 D2): a tap on one chooses what her taps on the forest have the spirit do, and it
// stays chosen until she picks another, so she can tap again and again. Walk is chosen at the start. There is no
// digging or raising of the land (ADR-0043 D1), nor any
// flowers action: flowers open by themselves where her green grows lush (ADR-0039). Buttons run to the very edges, so a
// near miss into the gutter still hits (children miss targets set in from the edge twice as often, nearly all into the
// gutter: Anthony et al.). Nothing on them is ever read: they are all pictures, drawn by look-and-sound.

export type Choice = "rain";
export const WEATHERS: readonly Choice[] = ["rain"];
export type Action = "walk" | "green";
export const ACTIONS: readonly Action[] = ["walk", "green"];
export type Control = Choice | Action;
export const CONTROLS: readonly Control[] = [...WEATHERS, ...ACTIONS];

export function isAction(control: Control): control is Action {
  return (ACTIONS as readonly Control[]).includes(control);
}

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

  // The button of a row or column a tap at `along` lands on, or nearest it within reach; `across` must be within reach.
  function nearest(row: TrayButton[], along: number, across: boolean, axis: "x" | "y"): Control | undefined {
    const first = row[0];
    const last = row.at(-1);
    if (first === undefined || last === undefined || !across) return undefined;
    const size = axis === "x" ? "width" : "height";
    if (along < first[axis] - TRAY_REACH_PX || along >= last[axis] + last[size] + TRAY_REACH_PX) return undefined;
    const k = Math.min(row.length - 1, Math.max(0, Math.floor((along - first[axis]) / first[size])));
    return row[k]!.control;
  }

  return {
    layout(width, height) {
      const weather = WEATHERS.map((control, k) => ({ control, x: k * BUTTON_PX, y: 0, width: BUTTON_PX, height: BUTTON_PX }));
      const top = Math.round(height / 2 - (ACTIONS.length * BUTTON_PX) / 2);
      const actions = ACTIONS.map((control, k) => ({ control, x: width - BUTTON_PX, y: top + k * BUTTON_PX, width: BUTTON_PX, height: BUTTON_PX }));
      buttons = [...weather, ...actions];
      return buttons.map((button) => ({ ...button }));
    },
    hit(x, y) {
      const weather = buttons.filter((button) => !isAction(button.control));
      const actions = buttons.filter((button) => isAction(button.control));
      return (
        nearest(weather, x, y < (weather[0]?.height ?? 0) + TRAY_REACH_PX, "x") ??
        nearest(actions, y, x >= (actions[0]?.x ?? Infinity) - TRAY_REACH_PX, "y")
      );
    },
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
