// How a fox moves (ADR-0045 D1), as the rabbits do (rabbit-moves.ts): its head, legs and tail turn at their joints. Each thing it
// does is a pose of its own, one passing smoothly into the next, and its legs go by the ground it covers: a trot, its legs by
// diagonal pairs, or, fast, a gallop, front and hind by turns.
import { Euler, type InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import { type Joint, posePart } from "./art-kinds.ts";

// The parts the art factory's fox is made of, and where each turns: a test keeps these the asset.json's own.
export const FOX_PARTS = ["head", "tail", "forel", "forer", "hindl", "hindr"] as const;
export type FoxPart = (typeof FOX_PARTS)[number];
export const FOX_JOINTS: Readonly<Record<FoxPart, Joint>> = {
  head: { at: [0.4, 0.52, 0] },
  tail: { at: [-0.27, 0.42, 0] },
  forel: { at: [0.25, 0.33, -0.075] },
  forer: { at: [0.25, 0.33, 0.075] },
  hindl: { at: [-0.17, 0.35, -0.08] },
  hindr: { at: [-0.17, 0.35, 0.08] },
};

// Angles are in radians: turned up is above 0 for the body, the head and the tail; a leg swings forward as its grows.
export interface FoxPose {
  pitch: number;
  sunk: number;
  nod: number;
  look: number;
  tail: number;
  swish: number;
  foreL: number;
  foreR: number;
  hindL: number;
  hindR: number;
}
const KEYS = ["pitch", "sunk", "nod", "look", "tail", "swish", "foreL", "foreR", "hindL", "hindR"] as const satisfies readonly (keyof FoxPose)[];

export const FOX_DOES = ["stand", "go", "stalk", "crouch", "leap", "carry", "seek", "sit", "duck", "beg"] as const;
export type FoxDoes = (typeof FOX_DOES)[number];

const POSES: Readonly<Record<FoxDoes, (t: number) => Partial<FoxPose>>> = {
  stand: (t) => ({ nod: 0.05 * Math.sin(t * 0.9), look: 0.3 * Math.sin(t * 0.6), tail: -0.35, swish: 0.15 * Math.sin(t * 1.1) }),
  go: () => ({ nod: -0.05, tail: -0.05 }),
  // Low, its head down, its tail behind it.
  stalk: () => ({ sunk: 0.05, nod: -0.3, tail: -0.2, foreL: 0.25, foreR: 0.25, hindL: -0.25, hindR: -0.25 }),
  // Down flat before it runs, only its tail's tip going.
  crouch: (t) => ({ sunk: 0.15, pitch: -0.05, nod: 0.06, tail: 0.08, swish: 0.28 * Math.sin(t * 5), foreL: 1.05, foreR: 1.05, hindL: 0.75, hindR: 0.75 }),
  leap: () => ({ nod: -0.25, tail: 0.25, foreL: 1.15, foreR: 1.05, hindL: -1, hindR: -0.9 }),
  // Its head up, for what it has in its mouth.
  carry: () => ({ nod: 0.12, tail: -0.1 }),
  seek: (t) => ({ nod: -0.45 + 0.1 * Math.sin(t * 7), look: 0.7 * Math.sin(t * 2.4), tail: -0.4 }),
  // Sitting on its haunches, its tail round it.
  sit: (t) => ({ pitch: 0.62, sunk: 0.1, nod: -0.5 + 0.02 * Math.sin(t * 1.6), tail: 0.55, swish: 0.9 + 0.12 * Math.sin(t * 1.2), foreL: -0.6, foreR: -0.6, hindL: 0.75, hindR: 0.75 }),
  // Going in at its den's mouth.
  duck: () => ({ sunk: 0.07, nod: -0.35, tail: -0.15, foreL: 0.35, foreR: 0.35, hindL: -0.35, hindR: -0.35 }),
  // A cub looking up for its dinner, its tail going.
  beg: (t) => ({ pitch: 0.06, nod: 0.12 + 0.1 * Math.sin(t * 2.7), look: 0.18 * Math.sin(t * 1.7), tail: 0.15, swish: 0.5 * Math.sin(t * 9) }),
};

const PASSES = 9;
const TURNS = 9;
// How far one whole stride takes a grown fox, in cells, at a trot and at a gallop, and the speed it gallops from.
const STRIDE = { trot: 0.85, gallop: 1.9 } as const;
const GALLOPS = 3.6;

interface Was {
  readonly share: Record<FoxDoes, number>;
  faces: number;
  seconds: number;
  stride: number;
  // How fast it goes, in its own lengths' worth of cells a second, passing smoothly as its poses do: its legs never stop dead.
  speed: number;
  x: number;
  y: number;
}

export interface FoxMoves {
  /** Creature `id`'s pose, doing `does`, at (x, y) in cells and this big, facing `faces`; how it is drawn facing, turning to that,
   * and how high its stride lifts it. */
  pose(id: number, does: FoxDoes, x: number, y: number, big: number, faces: number, seconds: number): { pose: FoxPose; faces: number; lift: number };
  keep(ids: ReadonlySet<number>): void;
  readonly known: number;
}

export function foxMoves(): FoxMoves {
  const all = new Map<number, Was>();
  const pose = {} as FoxPose;
  return {
    get known() {
      return all.size;
    },
    keep(ids) {
      for (const id of all.keys()) if (!ids.has(id)) all.delete(id);
    },
    pose(id, does, x, y, big, faces, seconds) {
      let was = all.get(id);
      if (was === undefined) all.set(id, (was = { share: Object.fromEntries(FOX_DOES.map((thing) => [thing, 0])) as Record<FoxDoes, number>, faces, seconds: -Infinity, stride: 0, speed: 0, x, y }));
      const passed = seconds - was.seconds;
      const left = passed > 0 ? Math.exp(-passed * PASSES) : 0;
      const turnLeft = passed > 0 ? Math.exp(-passed * TURNS) : 0;
      const went = Math.hypot(x - was.x, y - was.y);
      const goes = passed > 0 && passed < 1 ? went / passed / big : 0;
      const speed = (was.speed = goes + (was.speed - goes) * left);
      const round = Math.PI * 2;
      const away = was.faces - faces;
      was.faces = faces + (away - round * Math.round(away / round)) * turnLeft;
      const gallops = Math.min(1, Math.max(0, speed - GALLOPS));
      was.stride = went > 1 ? 0 : (was.stride + went / big / (STRIDE.trot + (STRIDE.gallop - STRIDE.trot) * gallops)) % 1;
      [was.seconds, was.x, was.y] = [seconds, x, y];

      for (const key of KEYS) pose[key] = 0;
      const own = seconds + id * 1.7;
      for (const thing of FOX_DOES) {
        const target = thing === does ? 1 : 0;
        const share = (was.share[thing] = target + (was.share[thing] - target) * left);
        if (share < 1e-3) continue;
        const doing = POSES[thing](own);
        for (const key of KEYS) pose[key] += share * (doing[key] ?? 0);
      }
      const strides = does === "leap" ? 0 : Math.min(1, speed / 0.7);
      const [swing, half] = [Math.sin(was.stride * round), Math.sin(was.stride * round + 0.5)];
      const trot = 0.5 * strides * (1 - gallops);
      const run = 0.95 * strides * gallops;
      pose.foreL += trot * swing + run * swing;
      pose.foreR += -trot * swing + run * half;
      pose.hindL += -trot * swing - run * swing;
      pose.hindR += trot * swing - run * half;
      pose.pitch += 0.12 * run * Math.cos(was.stride * round);
      pose.tail += 0.2 * run + 0.04 * trot * swing;
      return { pose, faces: was.faces, lift: 0.02 * trot * Math.abs(Math.cos(was.stride * round)) + 0.09 * run * Math.max(0, Math.cos(was.stride * round)) };
    },
  };
}

// A cub's own shape beside its mother's: its head this much bigger, its legs and tail this much shorter for it.
export const CUB_SHAPE = { head: 1.3, leg: 0.82, tail: 0.72 } as const;
/** A cub, on its shorter legs, is let down by this much of its size. */
export const CUB_SHORT = 0.35 * (1 - CUB_SHAPE.leg);

const turn = new Quaternion();
const euler = new Euler(0, 0, 0, "YZX");
const own = new Matrix4();
const sizing = new Matrix4();
const joint = new Vector3();

function part(skulk: InstancedMesh, name: FoxPart, instance: number, up: number, round: number, x: number, y = x, z = x): void {
  posePart(skulk, name, instance, turn.setFromEuler(euler.set(0, round, up)));
  if (x === 1 && y === 1 && z === 1) return;
  const mesh = (skulk.userData.parts as Record<string, InstancedMesh> | undefined)?.[name];
  if (mesh === undefined) return;
  mesh.getMatrixAt(instance, own);
  joint.fromArray(FOX_JOINTS[name].at);
  sizing.makeScale(x, y, z).setPosition(joint.x * (1 - x), joint.y * (1 - y), joint.z * (1 - z));
  mesh.setMatrixAt(instance, own.multiply(sizing));
}

/** Turns one drawn fox's parts to its pose: after its body's matrix is set. */
export function poseFox(skulk: InstancedMesh, instance: number, pose: FoxPose, cub: boolean): void {
  const { head, leg, tail } = cub ? CUB_SHAPE : { head: 1, leg: 1, tail: 1 };
  part(skulk, "head", instance, pose.nod, pose.look, head);
  part(skulk, "tail", instance, -pose.tail, pose.swish, tail);
  part(skulk, "forel", instance, pose.foreL, 0, 1, leg, 1);
  part(skulk, "forer", instance, pose.foreR, 0, 1, leg, 1);
  part(skulk, "hindl", instance, pose.hindL, 0, 1, leg, 1);
  part(skulk, "hindr", instance, pose.hindR, 0, 1, leg, 1);
}
