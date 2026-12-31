// What the bee and the butterfly move by alike (ADR-0045 D1): each thing one does is a pose of its own that keeps moving,
// and it passes from one to the next smoothly, each creature in its own time, its wings beating on from where they were,
// leaning into its turns. bee-moves.ts and butterfly-moves.ts say what each does and how its parts turn by its pose.

// Angles are in radians and lengths in cells.
export interface FlierPose {
  // The body: tipped nose up, leaning to its right, and where it is off its place, along the way it faces, to its right
  // and up.
  pitch: number;
  roll: number;
  along: number;
  aside: number;
  up: number;
  // Both wings, raised from how they lie at rest, and twisted, leading edge up; the hind wings, if it has them, a moment
  // behind; and the tail end, hanging down.
  wing: number;
  hind: number;
  twist: number;
  tail: number;
  // How far down it is from flying well (0) to flying low (1), and which way it is drawn facing.
  low: number;
  faces: number;
}

export const DOES = ["hover", "fly", "want", "sit"] as const;
export type Does = (typeof DOES)[number];

// Its wings: how many beats a second, how far up and down from the middle of the beat, and where that middle is.
export interface Beat {
  readonly rate: number;
  readonly reach: number;
  readonly middle: number;
  /** How much of its reach the beat has at a moment, for one that flutters and glides; all of it if not said. */
  readonly flutter?: (t: number) => number;
}

type Body = Omit<FlierPose, "wing" | "hind" | "twist" | "low" | "faces"> & { turn: number };
const BODY = ["pitch", "roll", "along", "aside", "up", "tail", "turn"] as const satisfies readonly (keyof Body)[];

/** How one kind flies. */
export interface Flight {
  readonly beats: Readonly<Record<Does, Beat>>;
  readonly poses: Readonly<Record<Does, (t: number) => Partial<Body>>>;
  /** How far the wings twist, as a share of their reach; how far the hind wings are behind, as a share of a beat; and
   * how far the body rises as the wings press down, in cells for each radian of the beat. */
  readonly twist: number;
  readonly behind: number;
  readonly heave: number;
}

// How quickly one passes into the next thing it does, and turns to a new way: the share of what is left that goes each
// second, as an exponent. It leans LEAN for each radian a second it turns, no further than LEAN_MOST, and into it at LEANS.
const PASSES = 5;
const TURNS = 8;
const LEAN = 0.16;
const LEANS = 12;
const LEAN_MOST = 0.6;

// How one was last drawn: how much of each thing it did was in its pose, how far through a beat its wings were, which
// way it faced and leaned, and when.
interface Was {
  readonly share: Record<Does, number>;
  beat: number;
  faces: number;
  lean: number;
  seconds: number;
}

export interface FlierMoves {
  /** Creature `id`'s pose now, doing `does` and turning to `faces`. The first time, and with no time passed since, it is all
   * of that at once. The pose is this one's until the next is asked for. */
  pose(id: number, does: Does, faces: number, seconds: number): FlierPose;
  /** Forgets every one but these. */
  keep(ids: ReadonlySet<number>): void;
  readonly known: number;
}

export function flierMoves({ beats, poses, twist, behind, heave }: Flight): FlierMoves {
  const all = new Map<number, Was>();
  const pose = {} as FlierPose;
  return {
    get known() {
      return all.size;
    },
    keep(ids) {
      for (const id of all.keys()) if (!ids.has(id)) all.delete(id);
    },
    pose(id, does, faces, seconds) {
      let was = all.get(id);
      if (was === undefined) all.set(id, (was = { share: { hover: 0, fly: 0, want: 0, sit: 0 }, beat: id * 0.37, faces, lean: 0, seconds: -Infinity }));
      const passed = seconds - was.seconds;
      const left = passed > 0 ? Math.exp(-passed * PASSES) : 0;
      const turnLeft = passed > 0 ? Math.exp(-passed * TURNS) : 0;
      was.seconds = seconds;
      const round = Math.PI * 2;
      const away = was.faces - faces;
      const before = was.faces;
      was.faces = faces + (away - round * Math.round(away / round)) * turnLeft;
      const turning = passed > 0 && passed < 1 ? (was.faces - before - round * Math.round((was.faces - before) / round)) / passed : 0;
      was.lean += (Math.max(-LEAN_MOST, Math.min(LEAN_MOST, turning * LEAN)) - was.lean) * (passed > 0 ? 1 - Math.exp(-passed * LEANS) : 1);

      // Each in its own time.
      const own = seconds + id * 1.7;
      const body: Body = { pitch: 0, roll: 0, along: 0, aside: 0, up: 0, tail: 0, turn: 0 };
      let [rate, reach, middle] = [0, 0, 0];
      for (const thing of DOES) {
        const target = thing === does ? 1 : 0;
        const share = (was.share[thing] = target + (was.share[thing] - target) * left);
        if (share < 1e-3) continue;
        const doing = poses[thing](own);
        for (const key of BODY) body[key] += share * (doing[key] ?? 0);
        const beat = beats[thing];
        rate += share * beat.rate;
        reach += share * beat.reach * (beat.flutter?.(own) ?? 1);
        middle += share * beat.middle;
      }
      // The beat runs on from where it was, so its wings never jump as it quickens or slows.
      if (Number.isFinite(passed) && passed > 0) was.beat = (was.beat + passed * rate) % 1;
      const through = was.beat * round;
      pose.pitch = body.pitch;
      pose.roll = body.roll + was.lean;
      pose.along = body.along;
      pose.aside = body.aside;
      pose.up = body.up - heave * reach * Math.sin(through);
      pose.tail = body.tail;
      pose.wing = middle + reach * Math.sin(through);
      pose.hind = middle + reach * Math.sin(through - behind * round);
      pose.twist = twist * reach * Math.cos(through);
      pose.low = was.share.want;
      pose.faces = was.faces + body.turn;
      return pose;
    },
  };
}
