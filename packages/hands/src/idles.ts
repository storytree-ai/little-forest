// What she does left alone (ADR-0047 D2; Mick, voice.note_69307eb2852a: "the focus should be idle animations for her to watch
// when her character idles, it interacts withe the rabbits and plants etc"). Soon after she stops comes the first, the reward for
// leaving her be (ADR-0057 D4, D5; Mick, voice.note_3788ab899509: "not tapping is what gives them the interesting stuff to watch"), and it
// belongs to the spot: she holds out a hand to a rabbit, smells a flower or trails her fingers in water, or else watches an animal, or
// plays by herself with nothing near. It is seen whole before her greening dance (play.ts). Then they build the longer she stays: she looks
// about, or, with an animal of any kind near, watches it, following it with her head and turning as it passes her (ADR-0052 D4);
// then turns to each thing that is near; then sits down
// in the grass, where a butterfly may come to her hand, and lies down, and sits up again. They are only how she looks
// (look-and-sound's spirit-puppet.ts): she never moves from where she stands, so no rabbit is startled and the ground greens
// on, and the moment a tap calls her, or she strolls off by herself (work.ts), dances or an event has her, they are over. In seconds of real time.
export type Idle = "about" | "offers" | "smells" | "trails" | "plays" | "watches" | "sits" | "lies";
// The side of the screen a thing is on from her: 1 the right, -1 the left.
export type Side = 1 | -1;

// What is round her at (x, y): which side a rabbit near enough to hold a hand out to is on (looking on one side only, if told
// one), a flower she can smell, water she can reach; and a butterfly that can come to her hand (or whether this one still can).
export interface Around {
  rabbit(x: number, y: number, side?: Side): Side | undefined;
  flower(x: number, y: number): Side | undefined;
  water(x: number, y: number): Side | undefined;
  butterfly(x: number, y: number, id?: number): number | undefined;
  // The animal most worth watching from there; or, told one's id, where that one is while it can still be watched.
  animal(x: number, y: number, id?: string): Watched | undefined;
  // Where that rabbit, flower or water on this side, or the animal of this id, is, for her to reach out to or look at.
  where?(doing: Idle, x: number, y: number, side: Side, id: string): Place | undefined;
}

// A place in the forest: in cells, and how high, as the land's own heights are.
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly high: number;
}

// An animal she watches: which it is; how far it is to the right of her on the screen, in cells (to the left, below 0); and how high
// she looks to see it, from -1, down at her feet, to 1, up in the air.
export interface Watched {
  readonly id: string;
  readonly across: number;
  readonly high: number;
}

export interface Idling {
  readonly doing: Idle;
  // How long she has been at it, and how long she still will be, in seconds; to which side; and how far her hand is held
  // out for a butterfly, 0 to 1.
  readonly seconds: number;
  readonly left: number;
  readonly side: Side;
  readonly held: number;
  // Watching an animal, how high she looks, -1 to 1.
  readonly high?: number;
  // Where the thing she does it to is, or was last.
  readonly at?: Place;
}

export interface Idles {
  readonly now: Idling | undefined;
  // The butterfly coming to her hand or on it, by its id.
  readonly guest: number | undefined;
  // Moves on, each frame, she standing at (x, y) with nothing else to do; if she is not, whatever she idled at is over. Dancing where
  // she stands she is still there, and after it goes on to the rest; anything else, a tap first of all, and the next is a first again.
  step(seconds: number, standing: boolean, x: number, y: number, dancing?: boolean): void;
}

// How long after she has come to a stop, and the taps with it, her reward comes, and after a dance the rest; and how long it is: long
// enough to bend down, do it and straighten up. To tune by watching.
export const REWARD_AFTER = 2;
export const REWARD_FOR = 5;
// How long she then looks about; how long she turns to each thing near, and how many times before she sits down; and how long she
// sits, and lies.
const ABOUT_FOR = 6;
const NEAR_FOR = 6;
const WATCHES_FOR = 8;
const NEAR_TURNS = 3;
const SITS_FOR = 24;
const LIES_FOR = 20;
export const REST_AFTER = REWARD_AFTER + REWARD_FOR + ABOUT_FOR + NEAR_TURNS * NEAR_FOR;
// How long her hand takes to come down when a rabbit goes, and to go out for a butterfly.
export const LEAVES_OFF = 0.8;
const HOLDS_OUT = 1;
// An animal this far past her other side, in cells, turns her round; and how quickly her head follows it up and down, in seconds.
const TURNS_ROUND = 0.4;
const FOLLOWS = 0.35;
// She has sat this long before a butterfly comes, and one comes only with this long left for it to stay. Up from
// lying, she is sitting already, this far into it.
const GUEST_AFTER = 3;
const GUEST_STAYS = 8;
export const SAT_BY = 1.4;

export function createIdles(around: Around): Idles {
  let stood = 0;
  let turns = 0;
  let side: Side = 1;
  let now: { doing: Idle; seconds: number; left: number; side: Side; held: number; high: number; at?: Place } | undefined;
  let guest: number | undefined;
  let watched = "";
  // Whether what she is at is her reward; and whether she has had it here.
  let rewarding = false;
  let rewarded = false;
  const done = new Set<Idle>();

  function begin(doing: Idle, length: number, to: Side = side, from = 0): void {
    side = to;
    now = { doing, seconds: from, left: length - from, side, held: 0, high: 0 };
    done.add(doing);
  }

  function watch(animal: Watched, length = WATCHES_FOR): void {
    watched = animal.id;
    begin("watches", length, animal.across < 0 ? -1 : 1);
    now!.high = animal.high;
  }

  // What is right by her first, whatever goes by further off.
  function reward(x: number, y: number): void {
    rewarding = true;
    const animal = around.animal(x, y);
    for (const [doing, to] of [["offers", around.rabbit(x, y)], ["smells", around.flower(x, y)], ["trails", around.water(x, y)]] as const) if (to !== undefined) return begin(doing, REWARD_FOR, to);
    if (animal !== undefined) watch(animal, REWARD_FOR);
    else begin("plays", REWARD_FOR);
  }

  // A rabbit first, then any animal, then a flower, then water: what she has not done here yet, or at least not just now, if she can.
  function near(x: number, y: number): void {
    turns += 1;
    const animal = around.animal(x, y);
    const found = ([["offers", around.rabbit(x, y)], ["watches", animal === undefined ? undefined : side], ["smells", around.flower(x, y)], ["trails", around.water(x, y)]] as const).filter(([, to]) => to !== undefined);
    const [doing, to] = found.find(([doing]) => !done.has(doing)) ?? found.find(([doing]) => doing !== now?.doing) ?? found[0] ?? (["plays", side] as const);
    if (doing === "watches") watch(animal!);
    else begin(doing, NEAR_FOR, to);
  }

  function next(x: number, y: number): void {
    if (now === undefined && !rewarded) reward(x, y);
    else if (now === undefined || rewarding) {
      // Not the same animal twice running.
      const animal = now?.doing === "watches" ? undefined : around.animal(x, y);
      rewarding = false;
      if (animal === undefined) begin("about", ABOUT_FOR);
      else watch(animal);
    }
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
    step(seconds, standing, x, y, dancing = false) {
      if (!standing) {
        stood = turns = 0;
        now = guest = undefined;
        rewarding = false;
        if (!dancing) {
          rewarded = false;
          done.clear();
        }
        return;
      }
      stood += seconds;
      if (stood < REWARD_AFTER) return;
      if (now !== undefined) {
        now.seconds += seconds;
        now.left -= seconds;
      }
      if (now === undefined || now.left <= 0) next(x, y);
      if (now!.doing === "offers" && now!.left > LEAVES_OFF && around.rabbit(x, y, now!.side) === undefined) now!.left = LEAVES_OFF;
      if (now!.doing === "watches" && now!.left > LEAVES_OFF) {
        const animal = around.animal(x, y, watched);
        if (animal === undefined) now!.left = LEAVES_OFF;
        else {
          if (Math.abs(animal.across) > TURNS_ROUND) side = now!.side = animal.across < 0 ? -1 : 1;
          now!.high += (animal.high - now!.high) * (1 - Math.exp(-seconds / FOLLOWS));
        }
      }
      // Had once it is as good as over: one cut short by a dance for the rain comes again.
      if (rewarding && now!.left <= LEAVES_OFF) rewarded = true;
      const at = around.where?.(now!.doing, x, y, now!.side, watched);
      if (at !== undefined) now!.at = at;
      if (guest !== undefined) guest = now!.doing === "sits" && now!.left > LEAVES_OFF ? around.butterfly(x, y, guest) : undefined;
      else if (now!.doing === "sits" && now!.seconds > GUEST_AFTER && now!.left > GUEST_STAYS) guest = around.butterfly(x, y);
      now!.held = Math.min(1, Math.max(0, now!.held + ((guest === undefined ? -1 : 1) * seconds) / HOLDS_OUT));
    },
  };
}
