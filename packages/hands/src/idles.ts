// What she does left alone (ADR-0047 D2; Mick, voice.note_69307eb2852a: "the focus should be idle animations for her to watch
// when her character idles, it interacts withe the rabbits and plants etc"). They build the longer she stays: she looks
// about; then turns to what is near, a rabbit, a flower or water, or plays by herself with nothing near; then sits down
// in the grass, where a butterfly may come to her hand, and lies down, and sits up again. They are only how she looks
// (look-and-sound's spirit-puppet.ts): she never moves from where she stands, so no rabbit is startled and the ground greens
// on, and the moment she walks, dances or an event has her they are over. In seconds of real time.
export type Idle = "about" | "offers" | "smells" | "trails" | "plays" | "sits" | "lies";
// The side of the screen a thing is on from her: 1 the right, -1 the left.
export type Side = 1 | -1;

// What is round her at (x, y): which side a rabbit near enough to hold a hand out to is on (looking on one side only, if told
// one), a flower she can smell, water she can reach; and a butterfly that can come to her hand (or whether this one still can).
export interface Around {
  rabbit(x: number, y: number, side?: Side): Side | undefined;
  flower(x: number, y: number): Side | undefined;
  water(x: number, y: number): Side | undefined;
  butterfly(x: number, y: number, id?: number): number | undefined;
}

export interface Idling {
  readonly doing: Idle;
  // How long she has been at it, and how long she still will be, in seconds; to which side; and how far her hand is held
  // out for a butterfly, 0 to 1.
  readonly seconds: number;
  readonly left: number;
  readonly side: Side;
  readonly held: number;
}

export interface Idles {
  readonly now: Idling | undefined;
  // The butterfly coming to her hand or on it, by its id.
  readonly guest: number | undefined;
  // Moves on, each frame, she standing at (x, y) with nothing else to do; if she is not, whatever she idled at is over.
  step(seconds: number, standing: boolean, x: number, y: number): void;
}

// How long she stands before she begins; how long she looks about; how long she turns to each thing near, and how many times
// before she sits down; and how long she sits, and lies.
export const IDLE_AFTER = 2.5;
const ABOUT_FOR = 6;
const NEAR_FOR = 6;
const NEAR_TURNS = 3;
const SITS_FOR = 24;
const LIES_FOR = 20;
export const REST_AFTER = IDLE_AFTER + ABOUT_FOR + NEAR_TURNS * NEAR_FOR;
// How long her hand takes to come down when a rabbit goes, and to go out for a butterfly.
export const LEAVES_OFF = 0.8;
const HOLDS_OUT = 1;
// She has sat this long before a butterfly comes, and one comes only with this long left for it to stay. Up from
// lying, she is sitting already, this far into it.
const GUEST_AFTER = 3;
const GUEST_STAYS = 8;
export const SAT_BY = 1.4;

export function createIdles(around: Around): Idles {
  let stood = 0;
  let turns = 0;
  let side: Side = 1;
  let now: { doing: Idle; seconds: number; left: number; side: Side; held: number } | undefined;
  let guest: number | undefined;

  function begin(doing: Idle, length: number, to: Side = side, from = 0): void {
    side = to;
    now = { doing, seconds: from, left: length - from, side, held: 0 };
  }

  // A rabbit first, then a flower, then water: but not what she has just done, if there is another.
  function near(x: number, y: number): void {
    turns += 1;
    const found = ([["offers", around.rabbit(x, y)], ["smells", around.flower(x, y)], ["trails", around.water(x, y)]] as const).filter(([, to]) => to !== undefined);
    const [doing, to] = found.find(([doing]) => doing !== now?.doing) ?? found[0] ?? (["plays", side] as const);
    begin(doing, NEAR_FOR, to);
  }

  function next(x: number, y: number): void {
    if (now === undefined) begin("about", ABOUT_FOR);
    else if (now.doing === "sits") begin("lies", LIES_FOR);
    else if (now.doing === "lies") begin("sits", SITS_FOR, side, SAT_BY);
    else if (turns < NEAR_TURNS) near(x, y);
    // Toward a rabbit, if one is by her.
    else begin("sits", SITS_FOR, around.rabbit(x, y) ?? side);
  }

  return {
    get now() {
      return now;
    },
    get guest() {
      return guest;
    },
    step(seconds, standing, x, y) {
      if (!standing) {
        stood = turns = 0;
        now = guest = undefined;
        return;
      }
      stood += seconds;
      if (stood < IDLE_AFTER) return;
      if (now !== undefined) {
        now.seconds += seconds;
        now.left -= seconds;
      }
      if (now === undefined || now.left <= 0) next(x, y);
      if (now!.doing === "offers" && now!.left > LEAVES_OFF && around.rabbit(x, y, now!.side) === undefined) now!.left = LEAVES_OFF;
      if (guest !== undefined) guest = now!.doing === "sits" && now!.left > LEAVES_OFF ? around.butterfly(x, y, guest) : undefined;
      else if (now!.doing === "sits" && now!.seconds > GUEST_AFTER && now!.left > GUEST_STAYS) guest = around.butterfly(x, y);
      now!.held = Math.min(1, Math.max(0, now!.held + ((guest === undefined ? -1 : 1) * seconds) / HOLDS_OUT));
    },
  };
}
