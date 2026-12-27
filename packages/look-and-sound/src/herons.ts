import { Euler, Group, InstancedMesh, Matrix4, Quaternion, SphereGeometry, type Texture, Vector3 } from "three";

import { COMING, GOING, type Heron, STRIKES_AT, STRIKING, SWALLOWING, WADING } from "@little-forest/animals/herons";

import { type ArtKinds, type Joint, posePart } from "./art-kinds.ts";
import { FISH_KIND, fishGeometry } from "./fish.ts";
import { FROG_KIND, frogGeometry } from "./frogs.ts";
import { coloured } from "./shapes.ts";

// The heron as drawn (animals' herons.ts), through the art seam: it comes over the trees with slow wingbeats, its legs trailing, and
// tips up to land; stands in the water, all but still; wades a slow step at a time; draws its neck back, and strikes. What it caught
// is seen, still, across its bill (ADR-0040 D7: shown plainly, no blood and no struggle), till it tips its head up and swallows it.
export const HERON_KIND = "heron";
// It is drawn this many times its size: a head taller than she is.
export const HERON_SCALE = 1.25;
export const HERON_JOINTS: Readonly<Record<"stand-neck" | "stand-legl" | "stand-legr" | "fly-wingl" | "fly-wingr", Joint>> = {
  "stand-neck": { at: [-0.01, 0.66, 0] },
  "stand-legl": { at: [-0.17, 0.57, -0.067] },
  "stand-legr": { at: [-0.17, 0.57, 0.067] },
  "fly-wingl": { at: [0.05, 0.2, -0.09] },
  "fly-wingr": { at: [0.05, 0.2, 0.09] },
};
// Its bill's tip as it stands, and how far behind the middle of it its feet are, before scaling.
export const BILL_TIP = [0.614, 1.27] as const;
const FEET = 0.17;
const [NECK_X, NECK_Y] = [HERON_JOINTS["stand-neck"].at[0]!, HERON_JOINTS["stand-neck"].at[1]!];
const NECK_LONG = Math.hypot(BILL_TIP[0] - NECK_X, BILL_TIP[1] - NECK_Y);
const NECK_LEANS = Math.atan2(BILL_TIP[1] - NECK_Y, BILL_TIP[0] - NECK_X);
const HIP = HERON_JOINTS["stand-legl"].at[1]!;
const LUNGES_MOST = 0.4;
// Flying, its body is this much higher than its lowest point is as it stands, before scaling.
const FLIES_OVER = 0.45;
// How many times it beats its wings a second, and how far.
const BEATS = 1.25;
const BEAT_FAR = 0.62;
const TURNS = 4;

export interface DrawnHerons {
  readonly group: Group;
  readonly standing: InstancedMesh;
  readonly flying: InstancedMesh;
  readonly frog: InstancedMesh;
  readonly fish: InstancedMesh;
  place(heron: Heron | undefined, alpha: number, seconds: number): void;
}

// How far its neck is swung (radians, down below 0) for its bill's tip to be this high over its feet, before scaling.
export const swungTo = (high: number): number => Math.asin(Math.max(-1, Math.min(1, (high - NECK_Y) / NECK_LONG))) - NECK_LEANS;

// `ground` gives the height of the land, or a water's bed, at (x, y) in meadow cells, and `surface` the water's over it.
export function buildHerons(kinds: ArtKinds, ramp: Texture, meadowSize: number, ground: (x: number, y: number) => number = () => 0, surface = ground): DrawnHerons {
  const standing = kinds.draw(HERON_KIND, "stand", 1, heronGeometry, ramp, "smooth");
  const flying = kinds.draw(HERON_KIND, "fly", 1, heronGeometry, ramp, "smooth");
  const frog = kinds.draw(FROG_KIND, "default", 1, frogGeometry, ramp, "smooth");
  const fish = kinds.draw(FISH_KIND, "default", 1, fishGeometry, ramp, "smooth");
  const meshes = [standing, flying, frog, fish];
  const group = new Group();
  for (const mesh of meshes) {
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();
  const turn = new Quaternion();
  const part = new Quaternion();
  const euler = new Euler(0, 0, 0, "YZX");
  let was: { id: number; faces: number; base: number; seconds: number } | undefined;

  function show(mesh: InstancedMesh, shown: boolean): void {
    mesh.count = shown ? 1 : 0;
    mesh.visible = shown;
    if (shown) mesh.instanceMatrix.needsUpdate = true;
  }

  function place(heron: Heron | undefined, alpha: number, seconds: number): void {
    if (heron === undefined) {
      was = undefined;
      for (const mesh of meshes) show(mesh, false);
      return;
    }
    const [x, y] = [heron.lastX + (heron.x - heron.lastX) * alpha, heron.lastY + (heron.y - heron.lastY) * alpha];
    const high = heron.lastHigh + (heron.high - heron.lastHigh) * alpha;
    if (was?.id !== heron.id) was = { id: heron.id, faces: -heron.heading, base: ground(x, y), seconds };
    const passed = Math.min(0.2, Math.max(0, seconds - was.seconds));
    was.seconds = seconds;
    const round = Math.PI * 2;
    const off = was.faces + heron.heading - round * Math.round((was.faces + heron.heading) / round);
    was.faces = -heron.heading + off * Math.exp(-passed * TURNS);
    // High up it does not rise and fall with every hill it passes over.
    was.base = ground(x, y) + (was.base - ground(x, y)) * Math.exp(-passed * 2) * Math.min(1, high);
    const [ahead, across] = [Math.cos(was.faces), -Math.sin(was.faces)];
    const aloft = heron.state === COMING || heron.state === GOING;
    show(standing, !aloft);
    show(flying, aloft);

    if (aloft) {
      // Coming down it tips up and holds its wings high, beating them quicker; rising it does the same.
      const low = 1 - Math.min(1, high / 1.6);
      const beat = Math.sin(seconds * Math.PI * 2 * BEATS * (heron.state === GOING ? 1.25 : 1));
      turn.setFromEuler(euler.set(0.35 * Math.max(-1, Math.min(1, off)), was.faces, 0.55 * low));
      at.set(x - half, was.base + high + (FLIES_OVER + 0.03 * beat) * HERON_SCALE, y - half);
      flying.setMatrixAt(0, matrix.compose(at, turn, scale.setScalar(HERON_SCALE)));
      const lifted = 0.12 + 0.25 * low + BEAT_FAR * beat;
      posePart(flying, "wingl", 0, part.setFromEuler(euler.set(lifted, 0, 0)));
      posePart(flying, "wingr", 0, part.setFromEuler(euler.set(-lifted, 0, 0)));
      for (const mesh of [frog, fish]) show(mesh, false);
      return;
    }

    const through = heron.lastThrough + (Math.max(heron.lastThrough, heron.through) - heron.lastThrough) * alpha;
    // Still, but for a slow breath.
    let neck = 0.025 * Math.sin(seconds * 0.9);
    let lunge = 0;
    let [swallowed, shrunk] = [0, 1];
    if (heron.state === STRIKING) {
      const down = swungTo((surface(x, y) - ground(x, y)) / HERON_SCALE);
      const drawn = smooth(through / 0.3);
      const struck = smooth((through - STRIKES_AT + 0.12) / 0.12) * (1 - smooth((through - 0.74) / 0.26));
      neck = 0.3 * drawn * (1 - smooth((through - STRIKES_AT + 0.12) / 0.12)) + down * struck;
      const reaches = (NECK_X + NECK_LONG * Math.cos(NECK_LEANS + down) + FEET) * HERON_SCALE;
      lunge = Math.max(-LUNGES_MOST, Math.min(LUNGES_MOST, heron.reach - reaches)) * struck;
    } else if (heron.state === SWALLOWING) {
      neck = 0.42 * smooth((through - 0.35) / 0.15) * (1 - smooth((through - 0.85) / 0.15));
      swallowed = smooth((through - 0.5) / 0.25);
      shrunk = 1 - smooth((through - 0.56) / 0.2);
    }
    const step = heron.state === WADING ? Math.sin(seconds * 3.4) : 0;
    const forward = FEET * HERON_SCALE + lunge;
    turn.setFromEuler(euler.set(0, was.faces, 0));
    at.set(x - half + ahead * forward, was.base + 0.02 * Math.abs(step), y - half + across * forward);
    standing.setMatrixAt(0, matrix.compose(at, turn, scale.setScalar(HERON_SCALE)));
    posePart(standing, "neck", 0, part.setFromEuler(euler.set(0, 0, neck)));
    // Its feet stay where they are as it leans to its prey.
    const lean = -Math.atan2(lunge, HIP * HERON_SCALE);
    posePart(standing, "legl", 0, part.setFromEuler(euler.set(0, 0, lean + 0.3 * step)));
    posePart(standing, "legr", 0, part.setFromEuler(euler.set(0, 0, lean - 0.3 * step)));

    // Its catch, across the end of its bill, and then down it.
    for (const [kind, mesh] of [["frog", frog], ["fish", fish]] as const) {
      const held = heron.prey === kind && shrunk > 0.02;
      show(mesh, held);
      if (!held) continue;
      const long = NECK_LONG * (0.96 - 0.42 * swallowed);
      const [tipX, tipY] = [(NECK_X + long * Math.cos(NECK_LEANS + neck)) * HERON_SCALE, (NECK_Y + long * Math.sin(NECK_LEANS + neck)) * HERON_SCALE];
      at.set(x - half + ahead * (forward + tipX), was.base + tipY - 0.1 * shrunk, y - half + across * (forward + tipX));
      mesh.setMatrixAt(0, matrix.compose(at, part.setFromEuler(euler.set(0, was.faces + Math.PI / 2, 0)), scale.setScalar(0.9 * shrunk)));
    }
  }

  return { group, standing, flying, frog, fish, place };
}

// A plain grey bird, while there is no accepted asset.
export function heronGeometry(): ReturnType<typeof coloured> {
  return coloured(new SphereGeometry(0.3, 12, 8).scale(1, 2, 0.7).translate(0, 0.6, 0), "#b7c2ce");
}

function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}
