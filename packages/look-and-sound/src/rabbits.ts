import {
  CircleGeometry,
  Color,
  Euler,
  Group,
  IcosahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { BURROWS_MOST, CAUGHT, COMING, DIGGING, FLOPS, GRAZING, HOP_SECONDS, HUNGRY, LEAP_SECONDS, LEAPS, LEAVING, RABBITS_MOST, RESTING, RUBS, SHELTERING, SLEEPING, SNIFFS, STANDS_UP, THIRSTY, TRUST_STEPS, TRUSTING, WARY, WATCHING, WITH_HER, type Rabbits } from "@little-forest/animals/rabbits";
import { TICK_SECONDS } from "@little-forest/meadow/clock";
import { BURROW_RADIUS, type Footprint } from "@little-forest/meadow/meadow";

import type { ArtKinds } from "./art-kinds.ts";
import { buildGoingRabbits, BURROW_SUNK, doorAt, GOING_REACH, goingPose, OUT_REACH, roundToMouth } from "./burrow-trip.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";
import { type Does, legsShort, poseRabbit, rabbitMoves, showLids } from "./rabbit-moves.ts";
import { coloured } from "./shapes.ts";
import { placeThought, THOUGHT_KIND, thoughtGeometry, thoughtsSince } from "./thoughts.ts";

// The rabbits as drawn, through the art seam: the accepted rabbit asset (Mick's pick, the Sculta one), or a code-drawn
// rabbit while there is none. Its head, ears, legs and tail move at their joints (rabbit-moves.ts). A rabbit doing well hops in little arcs and, where it munches, nibbles with its nose
// down in the grass; at the water's edge it laps with its nose to the water; digging, it scrabbles head down; at home,
// resting or asleep, it goes into its burrow at the mouth till it is out of sight, not drawn at all,
// and comes back out of it (ADR-0039 D5; burrow-trip.ts); and with no burrow yet it naps curled up low where it is. Bolting from rain it goes home the same way, only faster, or sits tight as low by a bush or tree (ADR-0044 D1). One that trusts her tells it with its body alone (ADR-0047 D4): it stands up on its back legs to see her, sniffs her and rubs its chin on her, flops on its side by her or leaps for joy. A hungry or thirsty rabbit (and one on its way out, which
// left because it was) shows it without words: thin, ears drooped, nose down sniffing at the ground, its colours dulled to a sad
// grey, and over it a thought of grass, or of a drop of water (thoughts.ts). How fed or watered a rabbit is shows
// only so: never a bar or a number. A baby (ADR-0040 D8) is the same rabbit, small, with a baby's big head and short ears, hopping lower, and grows. One instanced mesh for each, a soft shadow under every rabbit so she sees it leave
// the ground when it hops, and each burrow an opening dug into the slope, facing down the hill.
export const RABBIT_KIND = "rabbit";
export const BURROW_KIND = "burrow";

// A hop's top, in cells.
export const HOP_HEIGHT = 0.22;
// Digging, its body bobs this high, this fast.
const DIG_LIFT = 0.02;
const DIG_SPEED = 18;
// How big a newborn is beside a grown rabbit.
export const BABY_SIZE = 0.5;
// A burrow's slope is read SLOPE_STEP either side of it; flatter than EVEN (the glade's own gentle unevenness), the
// ground counts as even and its mouth faces the camera.
const SLOPE_STEP = 0.3;
const EVEN = 0.12;
// The most burrows drawn at once: those of the few places whose rabbits live near her.
const BURROWS_DRAWN = 4 * BURROWS_MOST;
export const HUNGRY_TINT = new Color("#c4c0cc");
// The thought bubble floats over the ears.
export const THOUGHT_HEIGHT = 1;
// How high a grown rabbit's ears reach: a smaller one's bubble floats as much lower as its ears are.
const EARS = 0.67;

// Within AT_DOOR cells of its burrow's middle, a rabbit is at its mouth. Which way one coming round faces is read LOOK
// along its way. One whose way changes by a burrow moves over in MOVES_OVER seconds.
const AT_DOOR = 0.02;
const LOOK = 0.02;
const MOVES_OVER = 0.3;

// A rabbit tips about its hind feet, this far behind its middle, so they stay on the ground.
const HIND_FEET = -0.08;
// Over on its side, flopped by her or lying where a fox put it down, it is over on its side, its middle this high off its feet and its side this far from it.
const SIDE_HIGH = 0.21;
const SIDE_DEEP = 0.15;
// How far ahead of its middle its nose is, and how near her middle it comes as it rubs its chin on her.
const NOSE = 0.36;
const TOUCHES = 0.12;
// How far through a hop each tick takes it.
const HOP_STEP = TICK_SECONDS / HOP_SECONDS;

// How a rabbit by a burrow was last drawn: the burrow and the reach it is brought round it from; how far round from its
// mouth it is; how far from where the meadow has it it is drawn; and what it moves over from, since when.
interface Trip {
  x: number;
  y: number;
  reach: number;
  turned: number;
  offX: number;
  offY: number;
  fromX: number;
  fromY: number;
  since: number;
}

// Where a rabbit is drawn, in meadow cells, and which way it faces.
interface Spot {
  x: number;
  y: number;
  faces: number;
}

export interface DrawnRabbits {
  readonly group: Group;
  readonly grazing: InstancedMesh;
  readonly hungry: InstancedMesh;
  // Those on their way into a burrow or out of one.
  readonly going: InstancedMesh;
  readonly thoughts: InstancedMesh;
  readonly thirsts: InstancedMesh;
  readonly shadows: InstancedMesh;
  readonly burrows: InstancedMesh;
  // Draws the rabbits as they are, alpha of the way from their last tick to this one, at this many seconds of real time,
  // and the burrows they dug: those to draw, and every one, as the rabbits' homes number them.
  place(rabbits: Rabbits, alpha: number, seconds: number, burrows?: readonly Footprint[], homes?: readonly Footprint[]): void;
}

// Room for the game's most rabbits, or for `most` (the performance harness's crowd); each stands on the land at the height
// `ground` gives at its (x, y) in meadow cells.
export function buildRabbits(kinds: ArtKinds, ramp: Texture, meadowSize: number, most = RABBITS_MOST, ground: (x: number, y: number) => number = () => 0): DrawnRabbits {
  const grazing = kinds.draw(RABBIT_KIND, "default", most, rabbitGeometry, ramp);
  // The same rabbit again, every part of it, for those that want something.
  const hungry = kinds.draw(RABBIT_KIND, "default", most, () => grazing.geometry, ramp);
  // The herds with a rabbit whose eyes are shut, this frame.
  const shut = new Set<InstancedMesh>();
  const inAndOut = buildGoingRabbits(grazing, most);
  const going = inAndOut.mesh;
  const thoughts = kinds.draw(THOUGHT_KIND, "grass", most, thoughtGeometry, ramp);
  const thirsts = kinds.draw(THOUGHT_KIND, "water", most, thoughtGeometry, ramp);
  const burrows = kinds.draw(BURROW_KIND, "default", BURROWS_DRAWN, burrowGeometry, ramp);
  const shadows = new InstancedMesh(
    new CircleGeometry(0.24, 14).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: "#2f4f1f", transparent: true, opacity: 0.25, depthWrite: false }),
    most,
  );
  for (const mesh of [grazing, hungry, going, thoughts, thirsts, shadows, burrows]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
  }
  const group = new Group();
  group.add(burrows, shadows, grazing, hungry, going, thoughts, thirsts);

  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler(0, 0, 0, "YZX");
  const size = new Vector3();
  const flat = new Vector3(1, 1, 1);
  const camera = towardCamera();
  // The burrow asset stands on its foot, which goes into the land; the one drawn in code is made sunk.
  const sunk = burrows.userData.fromAsset === true ? BURROW_SUNK : 0;
  // How each rabbit by a burrow was last drawn, by its id.
  const trips = new Map<number, Trip>();
  // And how each moves.
  const moves = rabbitMoves();
  // And how long each has wanted what it does.
  const wanting = thoughtsSince();

  // Which way the mouth of a burrow at (x, y) faces, turned down the hill, or on even ground toward the camera; and how
  // steep the hill is there.
  function mouthOf(x: number, y: number): { facing: number; steep: number } {
    const [slopeX, slopeY] = [(ground(x + SLOPE_STEP, y) - ground(x - SLOPE_STEP, y)) / (2 * SLOPE_STEP), (ground(x, y + SLOPE_STEP) - ground(x, y - SLOPE_STEP)) / (2 * SLOPE_STEP)];
    const steep = Math.hypot(slopeX, slopeY);
    return { facing: steep < EVEN ? Math.atan2(-camera.z, camera.x) : Math.atan2(slopeY, -slopeX), steep };
  }

  // Where a rabbit at (x, y) in meadow cells is drawn, and which way it faces: just there, but by the burrow it goes to
  // or comes from, or digs, brought round the bank to its mouth.
  function byBurrow(rabbits: Rabbits, rabbit: number, x: number, y: number, seconds: number, homes: readonly Footprint[]): Spot {
    const state = rabbits.state[rabbit];
    const id = rabbits.id[rabbit]!;
    const heading = rabbits.heading[rabbit]!;
    const inward = state === RESTING || state === SLEEPING || state === DIGGING || (state === SHELTERING && rabbits.tucked[rabbit] === 0);
    const at = state === DIGGING ? { x: rabbits.spotX[rabbit]!, y: rabbits.spotY[rabbit]! } : homes[rabbits.home[rabbit]!];
    const reach = inward ? GOING_REACH : OUT_REACH;
    let trip = trips.get(id);
    const known = trip !== undefined;
    if (trip === undefined) trips.set(id, (trip = { x: Infinity, y: Infinity, reach, turned: 0, offX: 0, offY: 0, fromX: 0, fromY: 0, since: -Infinity }));
    const [burrowX, burrowY] = at === undefined ? [Infinity, Infinity] : [at.x, at.y];
    const away = at === undefined ? Infinity : Math.hypot(x - burrowX, y - burrowY);
    // Its way changed while it was by a burrow: it moves over from how it was drawn, never in a jump. At the burrow's
    // middle both ways are the same.
    if (known && (trip.x !== burrowX || trip.y !== burrowY || trip.reach !== reach) && away > AT_DOOR) [trip.fromX, trip.fromY, trip.since] = [trip.offX, trip.offY, seconds];
    [trip.x, trip.y, trip.reach] = [burrowX, burrowY, reach];
    let [offX, offY, faces] = [0, 0, heading];
    if (away < reach) {
      const { facing } = mouthOf(burrowX, burrowY);
      const door = doorAt(BABY_SIZE + (1 - BABY_SIZE) * rabbits.grown[rabbit]!);
      const [outX, outY] = [Math.cos(facing), -Math.sin(facing)];
      const last = trip.turned;
      // Turned from the mouth's way by the nearest turn to its last, so it keeps on round the side it was going.
      const turnedAt = (px: number, py: number, near: number): number => {
        const turned = Math.atan2(py * outX - px * outY, px * outX + py * outY);
        return turned + Math.PI * 2 * Math.round((near - turned) / (Math.PI * 2));
      };
      const drawnAt = (px: number, py: number, turned: number): [number, number] => {
        const to = roundToMouth(Math.hypot(px, py), turned, door, reach);
        return [to.x * outX - to.z * outY, to.x * outY + to.z * outX];
      };
      const [px, py] = [x - burrowX, y - burrowY];
      // At the mouth it has come all the way round: it goes off from there by the nearer side.
      trip.turned = away <= AT_DOOR ? 0 : turnedAt(px, py, last);
      const [drawnX, drawnY] = drawnAt(px, py, trip.turned);
      [offX, offY] = [drawnX - px, drawnY - py];
      const [hx, hy] = [Math.cos(heading), Math.sin(heading)];
      if (away <= AT_DOOR) {
        // At the door: facing in as it goes, and out as it comes.
        const into = inward && rabbits.under[rabbit]! >= rabbits.lastUnder[rabbit]!;
        faces = into ? Math.atan2(-outY, -outX) : Math.atan2(outY, outX);
      } else {
        // The way its own way there takes it: looked at a little back along it as it comes nearer, a little on as it goes off.
        const step = px * hx + py * hy < 0 ? -LOOK : LOOK;
        const [nextX, nextY] = drawnAt(px + hx * step, py + hy * step, turnedAt(px + hx * step, py + hy * step, trip.turned));
        faces = Math.atan2((nextY - drawnY) / step, (nextX - drawnX) / step);
      }
    } else trip.turned = 0;
    const over = Math.min(1, (seconds - trip.since) / MOVES_OVER);
    if (over < 1) [offX, offY] = [trip.fromX + (offX - trip.fromX) * over, trip.fromY + (offY - trip.fromY) * over];
    [trip.offX, trip.offY] = [offX, offY];
    return { x: x + offX, y: y + offY, faces };
  }

  function place(rabbits: Rabbits, alpha: number, seconds: number, dug: readonly Footprint[] = [], homes: readonly Footprint[] = dug): void {
    let well = 0;
    let sad = 0;
    let meals = 0;
    let drops = 0;
    let shadowed = 0;
    let inOut = 0;
    // The rabbits long gone are forgotten.
    if (trips.size > 2 * rabbits.count + 8 || moves.known > 2 * rabbits.count + 8) {
      const here = new Set(rabbits.id.subarray(0, rabbits.count));
      moves.keep(here);
      for (const id of trips.keys()) if (!here.has(id)) trips.delete(id);
    }
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
      // Down in its burrow, out of sight.
      const under = rabbits.lastUnder[rabbit]! + (rabbits.under[rabbit]! - rabbits.lastUnder[rabbit]!) * alpha;
      if (under >= 1) continue;
      const atX = rabbits.lastX[rabbit]! + (rabbits.x[rabbit]! - rabbits.lastX[rabbit]!) * alpha;
      const atY = rabbits.lastY[rabbit]! + (rabbits.y[rabbit]! - rabbits.lastY[rabbit]!) * alpha;
      const caught = rabbits.state[rabbit] === CAUGHT;
      const seen = caught ? { x: atX, y: atY, faces: rabbits.heading[rabbit]! } : byBurrow(rabbits, rabbit, atX, atY, seconds, homes);
      const [x, z] = [seen.x - half, seen.y - half];
      const phase = rabbits.id[rabbit]! * 1.7;
      const floor = ground(x + half, z + half);
      const state = rabbits.state[rabbit];
      // One run off by a flood goes as briskly as it came, showing no want.
      const low = (state === HUNGRY || state === THIRSTY || state === LEAVING) && rabbits.flooded[rabbit] === 0;
      const hop = hopAt(rabbits, rabbit, alpha);
      const digging = state === DIGGING && rabbits.digging[rabbit] === 1;
      const big = BABY_SIZE + (1 - BABY_SIZE) * rabbits.grown[rabbit]!;
      if (under > 0) {
        // In at its burrow's mouth, or out of it: along the way in, which tips with the slope, onto which it ducks.
        const home = homes[rabbits.home[rabbit]!] ?? { x: atX, y: atY };
        const { facing, steep } = mouthOf(home.x, home.y);
        const inward = rabbits.under[rabbit]! >= rabbits.lastUnder[rabbit]!;
        const pose = goingPose(under, big);
        const [long, high] = [pose.long * big, pose.high * big];
        const tip = Math.atan(steep);
        const [outX, outZ, along] = [Math.cos(facing), -Math.sin(facing), pose.x * Math.cos(tip)];
        const [px, pz] = [home.x - half + outX * along, home.y - half + outZ * along];
        const stands = ground(px + half, pz + half);
        const slides = ground(home.x, home.y) - pose.x * Math.sin(tip);
        turn.setFromEuler(euler.set(0, inward ? facing + Math.PI : facing, (inward ? tip : -tip) * pose.ducked));
        going.setMatrixAt(inOut, matrix.compose(at.set(px, stands + (slides - stands) * pose.ducked, pz), turn, size.set(long, high, long)));
        inAndOut.pose(inOut, inward, pose.x, long, high, pose.ducked, 1 - rabbits.grown[rabbit]!);
        inOut += 1;
        // Its soft shadow goes in with it.
        const left = 1 - pose.gone;
        if (left > 0) shadows.setMatrixAt(shadowed++, matrix.compose(at.set(px, stands + 0.02, pz), turn.identity(), size.setScalar(long * left)));
        continue;
      }
      // A hungry or thirsty rabbit's hops are half as high.
      const strength = low ? 0.5 : 1;
      const lift = big * (Math.sin(Math.PI * hop) * HOP_HEIGHT * strength + (digging ? DIG_LIFT * Math.abs(Math.sin(seconds * DIG_SPEED + phase)) : 0));
      const { pose, faces } = moves.pose(rabbits.id[rabbit]!, doing(rabbits, rabbit, low, digging, hop), hop, strength, -seen.faces, seconds, leapAt(rabbits, rabbit, alpha));
      const young = 1 - rabbits.grown[rabbit]!;
      // Stretched a little long in the air, as a hop does.
      const long = 1 + 0.1 * Math.sin(Math.PI * hop);
      // Held in a mouth it hangs; laid down, it lies on its side, still.
      const lies = (caught ? 1 - Math.min(1, rabbits.aloft[rabbit]! / 0.12) : 0) + pose.side;
      const turned = faces + pose.turn;
      turn.setFromEuler(euler.set((lies * Math.PI) / 2, turned, pose.pitch));
      const feet = HIND_FEET * long * big;
      const [fore, down] = [feet * (1 - Math.cos(pose.pitch)), feet * Math.sin(pose.pitch) + (pose.sunk + legsShort(young)) * big];
      const over = lies * SIDE_HIGH * big;
      const up = lift + pose.lift * big + Math.abs(lies) * SIDE_DEEP * big + (caught ? rabbits.aloft[rabbit]! : 0);
      // A smaller one, its nose less far ahead of it, comes nearer to touch her.
      const ahead = pose.reach * (TRUST_STEPS[TRUSTING]!.near - NOSE * big - TOUCHES);
      const [bodyX, bodyZ] = [x + Math.cos(faces) * ahead, z - Math.sin(faces) * ahead];
      matrix.compose(at.set(bodyX + Math.cos(turned) * fore - Math.sin(turned) * over, floor - down + up, bodyZ - Math.sin(turned) * fore - Math.cos(turned) * over), turn, size.set(long, pose.high, pose.wide).multiplyScalar(big));
      const herd = low ? hungry : grazing;
      const instance = low ? sad : well;
      herd.setMatrixAt(instance, matrix);
      if (poseRabbit(herd, instance, pose, young)) shut.add(herd);
      if (low) {
        hungry.setColorAt(sad, HUNGRY_TINT);
        const thirsty = rabbits.thirsty[rabbit] === 1;
        const age = wanting.age(rabbits.id[rabbit]!, thirsty ? "water" : "grass", seconds);
        const over = placeThought(matrix, x, floor + THOUGHT_HEIGHT - (1 - big) * EARS, z, age, seconds, phase);
        if (thirsty) thirsts.setMatrixAt(drops++, over);
        else thoughts.setMatrixAt(meals++, over);
        sad += 1;
      } else well += 1;
      shadows.setMatrixAt(shadowed++, matrix.compose(at.set(bodyX, floor + 0.02, bodyZ), turn.identity(), size.setScalar(big / (1 + 2 * (lift + pose.lift * big)))));
    }
    const shown = Math.min(dug.length, BURROWS_DRAWN);
    for (let burrow = 0; burrow < shown; burrow += 1) {
      const { x, y } = dug[burrow]!;
      // Its mouth turned down the hill and tipped with the slope; on even ground, toward the camera.
      const { facing, steep } = mouthOf(x, y);
      turn.setFromEuler(euler.set(0, facing, -Math.atan(steep)));
      at.set(0, -sunk, 0).applyQuaternion(turn);
      burrows.setMatrixAt(burrow, matrix.compose(at.set(at.x + x - half, at.y + ground(x, y), at.z + y - half), turn, flat));
    }
    wanting.settle();
    for (const herd of [grazing, hungry]) showLids(herd, shut.has(herd));
    shut.clear();
    grazing.count = well;
    hungry.count = sad;
    going.count = inOut;
    thoughts.count = meals;
    thirsts.count = drops;
    shadows.count = shadowed;
    burrows.count = shown;
    for (const mesh of [grazing, hungry, going, thoughts, thirsts, shadows, burrows]) mesh.instanceMatrix.needsUpdate = true;
    if (hungry.instanceColor) hungry.instanceColor.needsUpdate = true;
  }

  return { group, grazing, hungry, going, thoughts, thirsts, shadows, burrows, place };
}

// How far through its hop a rabbit is drawn, alpha of the way from its last tick to this one: it glides through the hop as
// it does over the ground. On the tick it lands its hop reads 0.
function hopAt(rabbits: Rabbits, rabbit: number, alpha: number): number {
  const hop = rabbits.hop[rabbit]!;
  if (alpha >= 1 || (rabbits.x[rabbit] === rabbits.lastX[rabbit] && rabbits.y[rabbit] === rabbits.lastY[rabbit])) return hop;
  return Math.max(0, (hop === 0 ? 1 : hop) - HOP_STEP * (1 - alpha));
}

// How far through a leap for joy a rabbit by her is drawn, alpha of the way from its last tick to this one; 0 for none.
function leapAt(rabbits: Rabbits, rabbit: number, alpha: number): number {
  if (rabbits.state[rabbit] !== WITH_HER || rabbits.showing[rabbit] !== LEAPS) return 0;
  return Math.max(0, rabbits.shown[rabbit]! - TICK_SECONDS * (1 - alpha)) / LEAP_SECONDS;
}

// What its body shows of its trust in her: a leap goes on top of sitting by her.
const SHOWS: Readonly<Record<number, Does>> = { [STANDS_UP]: "stand", [SNIFFS]: "sniff", [RUBS]: "rub", [FLOPS]: "flop" };

// What a rabbit is doing, of the things it has a pose for (rabbit-moves.ts); on its way somewhere, none of them.
function doing(rabbits: Rabbits, rabbit: number, low: boolean, digging: boolean, hop: number): Does | undefined {
  if (rabbits.state[rabbit] === CAUGHT) return rabbits.aloft[rabbit]! > 0.12 ? "limp" : "lie";
  const shows = rabbits.state[rabbit] === COMING || rabbits.state[rabbit] === WITH_HER ? SHOWS[rabbits.showing[rabbit]!] : undefined;
  if (shows !== undefined) return shows;
  if (rabbits.state[rabbit] === WARY || rabbits.state[rabbit] === WATCHING || (rabbits.state[rabbit] === COMING && hop === 0)) return "stare";
  if (low) return "want";
  if (rabbits.state[rabbit] === SLEEPING && rabbits.home[rabbit]! < 0) return "nap";
  if (rabbits.tucked[rabbit] === 1) return "tuck";
  if (rabbits.munching[rabbit] === 1) return "nibble";
  if (rabbits.drinking[rabbit] === 1) return "lap";
  if (digging) return "dig";
  return (rabbits.state[rabbit] === GRAZING || rabbits.state[rabbit] === WITH_HER) && hop === 0 ? "sit" : undefined;
}

// A round little rabbit, three quarters of a cell long, its feet at the origin and its face at +X: a fawn body and
// head, cream belly and tail, two tall ears pink inside, dark eyes and a pink nose.
export function rabbitGeometry(): BufferGeometry {
  return mergeGeometries([
    coloured(new IcosahedronGeometry(0.2, 1).scale(1.25, 0.95, 0.95).translate(-0.06, 0.2, 0), "#c8a27c"),
    coloured(new IcosahedronGeometry(0.15, 1).scale(1.1, 0.7, 0.8).translate(-0.02, 0.12, 0), "#f3e6d3"),
    coloured(new IcosahedronGeometry(0.13, 1).translate(0.17, 0.34, 0), "#c8a27c"),
    coloured(new IcosahedronGeometry(0.07, 0).translate(-0.3, 0.22, 0), "#f3e6d3"),
    ...[-1, 1].map((side) => coloured(new IcosahedronGeometry(0.05, 1).scale(0.6, 2.6, 1).rotateX(side * -0.25).translate(0.12, 0.54, side * 0.06), "#c8a27c", 1)),
    ...[-1, 1].map((side) => coloured(new IcosahedronGeometry(0.028, 0).scale(0.6, 2.8, 1).rotateX(side * -0.25).translate(0.14, 0.54, side * 0.06), "#f2a7a0", 1)),
    ...[-1, 1].map((side) => coloured(new IcosahedronGeometry(0.022, 0).translate(0.26, 0.38, side * 0.06), "#332421")),
    coloured(new IcosahedronGeometry(0.02, 0).translate(0.3, 0.33, 0), "#e7848a"),
  ])!;
}

// The burrow drawn in code, while there is no burrow asset (art/assets/burrow): dug into the hill (ADR-0039 D5, Mick: "so it looks like a burrow into a hill"): a low bank of earth with
// the dark mouth of the hole in its face, leaning back a little, an arch of dug earth round it, and the soil thrown out spread down
// the slope in front, with a few clods. Its mouth faces +x, turned down the hill where it stands; the bank's foot and
// the spread soil go a little below the ground, so on a slope they sit into the land.
export const BURROW_HOLE = "#20160f";
export function burrowGeometry(): BufferGeometry {
  // The mouth leans back a little, so from the camera high over the forest she sees into it.
  const [mouth, lean, front] = [0.24, 0.55, 0.24];
  const inFace = (geometry: BufferGeometry) => geometry.rotateY(Math.PI / 2).rotateZ(lean).translate(front, -0.02, 0);
  return mergeGeometries([
    coloured(new SphereGeometry(0.27, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1.15).translate(-0.1, -0.03, 0), "#9a7048"),
    coloured(inFace(new CircleGeometry(mouth, 16, 0, Math.PI)), BURROW_HOLE),
    coloured(inFace(new TorusGeometry(mouth, 0.035, 6, 12, Math.PI)), "#7a5636"),
    coloured(new IcosahedronGeometry(0.12, 1).scale(1, 0.25, 1.6).translate(0.38, -0.01, 0), "#8a6440"),
    ...[-0.9, 0.2, 1.1].map((turn) => coloured(new IcosahedronGeometry(0.045, 0).translate(0.36 + Math.cos(turn) * 0.08, 0.015, Math.sin(turn) * 0.22), "#7a5636")),
  ])!;
}

function towardCamera(): Vector3 {
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  return new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
}
