// The way of taking a short moment from her so she has something to watch (ADR-0047 D3; Mick, voice.note_e0e63403c430:
// "Events are short but I'm happy for them to lock her out, just change the camera or do something to show the change, taps
// shouldn't do anything in an event unless there's a reason to need them"). Every event opens with the same cue, the camera
// easing over to what it shows as two soft bars close in from the top and bottom (events-view.ts), and gives her walking back with the same
// move in reverse. While it is on, her taps do nothing, the weather's switch among them, unless the event asks for one, and none is
// kept for afterwards. Never two at once; and it always ends, by itself or after EVENT_MOST. It moves on only by the frames
// drawn, so a hidden page holds it and it goes on, and ends, once she is back.
export const CLOSES = 1.1;
export const EVENT_MOST = 100;
// How far behind the camera runs in an event, in seconds: slower than it follows her.
export const EVENT_BEHIND = 0.75;

export interface GameEvent {
  // Moves it on, each frame; whether it is still going on.
  step(seconds: number): boolean;
  // Where the camera looks, in meadow cells.
  look(): { x: number; y: number };
  // Her tap at (x, y) in meadow cells, if it ever asks for one.
  tap?(x: number, y: number): void;
}

export interface Events {
  // Whether an event has her: from its first moment till the camera is back with her.
  readonly locked: boolean;
  // Whether the bars are closed in: from its first moment till the camera sets off back.
  readonly shown: boolean;
  // Where the camera looks; undefined for at her.
  readonly look: { x: number; y: number } | undefined;
  // Whether it began: not while another is on.
  begin(event: GameEvent): boolean;
  step(seconds: number): void;
  // A tap of hers at (x, y) in meadow cells, undefined off the forest: whether the event took it, to act on or to let go by.
  tap(at: { x: number; y: number } | undefined): boolean;
  // Drops it at once: a forest started over.
  stop(): void;
}

// begun and ended: as an event takes her walking, and as it is hers again.
export function createEvents(begun: () => void = () => {}, ended: () => void = () => {}): Events {
  let on: GameEvent | undefined;
  let lasted = 0;
  let closing = 0;
  return {
    get locked() {
      return on !== undefined || closing > 0;
    },
    get shown() {
      return on !== undefined;
    },
    get look() {
      return on?.look();
    },
    begin(event) {
      if (this.locked) return false;
      [on, lasted] = [event, 0];
      begun();
      return true;
    },
    step(seconds) {
      if (on !== undefined) {
        lasted += seconds;
        if (on.step(seconds) && lasted < EVENT_MOST) return;
        [on, closing] = [undefined, CLOSES];
      } else if (closing > 0) {
        closing = Math.max(0, closing - seconds);
        if (closing === 0) ended();
      }
    },
    tap(at) {
      if (!this.locked) return false;
      if (at !== undefined) on?.tap?.(at.x, at.y);
      return true;
    },
    stop() {
      const was = this.locked;
      [on, closing] = [undefined, 0];
      if (was) ended();
    },
  };
}
