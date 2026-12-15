// What the browser would do with a small child's long press, drag or pinch: open a menu, select, drag an image, zoom.
// None of it belongs in her game.
const SUPPRESSED = ["contextmenu", "selectstart", "dragstart", "gesturestart"] as const;

export function guardPage(target: EventTarget): void {
  for (const type of SUPPRESSED) target.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
