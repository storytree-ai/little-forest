// Her touches, read forgivingly. A three-year-old's taps succeed far more often than her drags, she holds a tap a long
// while, rests her palm and wrist on the screen, and mashes (Vatavu 2015; Sesame Workshop 2012). So: a tap is a press
// and release that moves less than about 10 mm, held up to about 5 s, firing on release and never on a hidden long
// press; only the first finger acts; palms, the bottom strip, repeats on one spot and holdovers do nothing.
//
// The reader is plain state fed by pointer events (in CSS px, ms), so a test can drive it a contact at a time;
// listenForTaps binds it to the canvas.

// How far a press may wander and still be a tap: about 10 mm, about 40 CSS px on the Tab A9+.
export const TAP_SLOP_PX = 40;
// How long she may hold a tap: under-4s hold taps up to about 5 s.
export const TAP_HOLD_MS = 5000;
// A second tap on the same spot this soon after the last is a double tap or mashing: it counts once.
export const REPEAT_MS = 400;
export const REPEAT_PX = 40;
// A touch landing this soon after the scene changed under her finger is a holdover from before.
export const HOLDOVER_MS = 300;
// The share of the screen's height, along its bottom, where she rests her wrists: inert.
export const BOTTOM_STRIP = 0.1;
// A contact this wide or tall (where the browser reports its size) is a palm, not a fingertip: about 22 mm.
export const PALM_PX = 90;

export interface Contact {
  id: number;
  x: number;
  y: number;
  time: number;
  // The contact's size in CSS px where the browser reports it (1 or absent where it does not).
  width?: number;
  height?: number;
  // The mouse button pressed; 0 (or absent) for touch, pen and the primary button.
  button?: number;
}

export interface TapReader {
  down(contact: Contact): void;
  move(contact: Contact): void;
  up(contact: Contact): void;
  cancel(id: number): void;
  resize(height: number): void;
  sceneChanged(time: number): void;
}

// `pressed` is told as a press that may be a tap lands: what she sees then is what she means (ADR-0040 D5: the view may
// move on while she holds).
export function createTapReader(onTap: (x: number, y: number, time: number) => void, height: number, pressed: () => void = () => {}): TapReader {
  let screenHeight = height;
  // The one pointer that may tap, while it is down.
  let press: { id: number; x: number; y: number; time: number; dragged: boolean } | undefined;
  let changedAt = -Infinity;
  // The last tap seen, counted or not, so a run of mashing on one spot stays one tap.
  let last: { x: number; y: number; time: number } | undefined;

  const palm = (contact: Contact): boolean => Math.max(contact.width ?? 0, contact.height ?? 0) >= PALM_PX;

  return {
    down(contact) {
      if (press !== undefined) return;
      if ((contact.button ?? 0) !== 0 || palm(contact)) return;
      if (contact.y >= screenHeight * (1 - BOTTOM_STRIP)) return;
      if (contact.time - changedAt < HOLDOVER_MS) return;
      press = { id: contact.id, x: contact.x, y: contact.y, time: contact.time, dragged: false };
      pressed();
    },
    move(contact) {
      if (press?.id !== contact.id) return;
      if (Math.hypot(contact.x - press.x, contact.y - press.y) >= TAP_SLOP_PX) press.dragged = true;
    },
    up(contact) {
      if (press?.id !== contact.id) return;
      this.move(contact);
      const { x, y, time, dragged } = press;
      press = undefined;
      if (dragged || contact.time - time > TAP_HOLD_MS) return;
      const repeat = last !== undefined && time - last.time < REPEAT_MS && Math.hypot(x - last.x, y - last.y) < REPEAT_PX;
      last = { x, y, time };
      if (!repeat) onTap(x, y, time);
    },
    cancel(id) {
      if (press?.id === id) press = undefined;
    },
    resize(height) {
      screenHeight = height;
    },
    sceneChanged(time) {
      changedAt = time;
    },
  };
}

// Feeds the reader from the canvas's pointer events, in CSS px from its corner, and keeps the browser from scrolling,
// zooming or making a mouse event of any of it.
export function listenForTaps(canvas: HTMLElement, reader: TapReader): void {
  const contact = (event: PointerEvent): Contact => {
    const box = canvas.getBoundingClientRect();
    return { id: event.pointerId, x: event.clientX - box.left, y: event.clientY - box.top, time: event.timeStamp, width: event.width, height: event.height, button: event.button };
  };
  const on = (type: string, handle: (event: PointerEvent) => void): void =>
    canvas.addEventListener(
      type,
      (event) => {
        event.preventDefault();
        handle(event as PointerEvent);
      },
      { passive: false },
    );
  on("pointerdown", (event) => reader.down(contact(event)));
  on("pointermove", (event) => reader.move(contact(event)));
  on("pointerup", (event) => reader.up(contact(event)));
  on("pointercancel", (event) => reader.cancel(event.pointerId));
}
