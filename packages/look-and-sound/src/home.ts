import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Shape, ShapeGeometry, TubeGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { SPIRIT_COLOURS } from "./forest-spirit.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";
import { mulberry32 } from "./scenery.ts";
import { coloured } from "./shapes.ts";

// Her home as drawn (contract_48a67b77a921, 2.4; ADR-0051 D12), grown out of the forest's own things and standing square to the camera. A bed
// of moss between two logs, curled fern fronds at its ends, with a blanket of petals; then a roof of big leaves over it on four young
// trunks, open to her sight; then, under that same roof, walls of trunks with a door and a round window. By night its bellflowers glow
// one after another, and her own light drifts up out of it as she sleeps, so there is always something to watch.
//
// All in cells, x across the screen, y up and z along the ground toward the camera, from the middle of it.
export const HALF_WIDE = 1.15;
// Where she lies in her bed, and where her door is: how far down the screen, and across it to the right.
export const BED_AT = 0.22;
// Toward her pillow a little, so that her head is on it.
export const PILLOW_WAY = -0.05;
export const DOOR_AT = { down: 0.72, across: 0.5 } as const;
const EAVE = { y: 1.5, z: 0.82 } as const;
const RIDGE = 2.12;
const FRONT = 0.62;
const WINDOW = { x: -0.45, y: 0.86, wide: 0.3, tall: 0.37 } as const;

const BARK = ["#7a5540", "#86604a", "#6f4c39", "#8d6850"] as const;
const LEAVES = ["#6f9a4a", "#7fab55", "#628c44", "#8db863"] as const;
const PETALS = ["#e79aa8", "#f0b3b4", "#dd8699", "#f4c6bd"] as const;
const MOSS = "#8fae5d";
const FERN = "#5f8f4a";
const PILLOW = "#f3e8d2";
const FRAME = "#c99a62";
const DOOR = "#b5563f";
const DOOR_DARK = "#8f3f31";
const KNOB = "#f2cf6b";
const STONE = "#b9b3a4";
const WARM = new Color("#ffd27a");
const PANE_BY_DAY = new Color("#7f9aa0");
const BELL_BY_DAY = new Color("#e8d9c0");
const HER_LIGHT = "#cdb6f0";

// How much nearer the camera than where they are, in cells, she is drawn as she lies in it or stands before it, and the blanket over her;
// and she before her door.
const SHE_NEARER = { bed: 0.75, house: 1.2 } as const;
const BLANKET_NEARER = 0.85;
// How long a mote of her light takes to rise and fade, how many there are, and how high they go.
const MOTES = 11;
const MOTE_SECONDS = 6.5;
const MOTE_RISES = 1.9;
// Each bell lights this long after the last, as a share of the evening's darkening.
const BELLS: readonly (readonly [x: number, y: number, z: number, from: number])[] = [
  [-0.62, 0.62, 0.3, 1], [0.86, 0.36, 0.3, 1], [-0.98, 1.3, 0.86, 2], [0.02, 1.3, 0.88, 3], [0.98, 1.3, 0.86, 2],
];

// The leaf that bends over her in her bed on a rainy night before her roof (contract_e8ce1410f3a1, 2.8; ADR-0051 D13): where it comes up, behind
// her pillow; which way it bows, across her to her feet; how long its stalk and its blade are, and how wide the blade is.
const LEAF = { x: -1, z: -0.62, way: 0.48, stalk: 1.3, long: 1.95, wide: 1.45 } as const;
const [STALK_RINGS, STALK_SIDES, BLADE_ROWS, BLADE_SIDES] = [9, 6, 16, 8];
const DROPS = 4;

// What of it is drawn: where it stands in meadow cells and at what height, how far it has grown (0 none, 1 its bed, 2 its roof,
// 3 its house), its door this far open, this brightly lit, she this far up at its window, its blanket this far drawn up over her,
// and the leaf this far come up and bent over her.
export interface HomeLook {
  readonly x: number;
  readonly y: number;
  readonly floor: number;
  readonly grown: number;
  readonly open?: number;
  readonly lit?: number;
  readonly inside?: number;
  readonly covered?: number;
  readonly leaf?: number;
}

export interface Home {
  readonly group: Group;
  readonly bed: Group;
  readonly roof: Group;
  readonly walls: Group;
  readonly door: Mesh;
  readonly window: Mesh;
  readonly sleeper: Mesh;
  readonly motes: InstancedMesh;
  readonly leaf: Mesh;
  // Draws it so at this many seconds of real time; or given none, not at all.
  update(look: HomeLook | undefined, seconds?: number): void;
  // How much nearer the camera than her feet she is to be drawn at (x, y), if she is before it or in it (forest-spirit.ts's before).
  covers(x: number, y: number): number | undefined;
}

// Whether a tap that lands at (x, y) on the ground is on it: a tap on its roof lands on the ground a way behind it, by how high it stands.
const TAP_NEAR = 0.35;
export function touchesHome({ x: atX, y: atY, grown }: Pick<HomeLook, "x" | "y" | "grown">, x: number, y: number): boolean {
  if (grown <= 0) return false;
  const [dx, dy] = [x - atX, y - atY];
  const [across, down] = [(dx - dy) * Math.SQRT1_2, (dx + dy) * Math.SQRT1_2];
  const tall = (grown > 1 ? RIDGE : 0.7) / Math.tan((ELEVATION_DEGREES * Math.PI) / 180);
  return Math.abs(across) < (grown > 1 ? HALF_WIDE : 0.85) + TAP_NEAR && down < FRONT + TAP_NEAR && down > -tall - TAP_NEAR;
}

type Point = readonly [number, number];
const shape = (points: readonly Point[]): Shape => {
  const drawn = new Shape();
  points.forEach(([x, y], k) => (k === 0 ? drawn.moveTo(x, y) : drawn.lineTo(x, y)));
  return drawn;
};
// A doorway: straight sides and a round top, this wide either way of its middle and this tall in all.
function arch(half: number, tall: number): Shape {
  const drawn = new Shape();
  drawn.moveTo(-half, 0);
  drawn.lineTo(half, 0);
  drawn.lineTo(half, tall - half);
  drawn.absarc(0, tall - half, half, 0, Math.PI, false);
  drawn.closePath();
  return drawn;
}

// A log or a trunk from one place to another, a little thinner at its far end.
function log(from: Vector3, to: Vector3, thick: number, colour: string): BufferGeometry {
  const way = to.clone().sub(from);
  const geometry = new CylinderGeometry(thick * 0.85, thick, way.length(), 8);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.clone().normalize()));
  return coloured(geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), colour);
}

const ball = (radius: number, colour: string, at: Vector3, wide = 1, tall = 1, deep = 1): BufferGeometry => coloured(new IcosahedronGeometry(radius, 2).scale(wide, tall, deep).translate(at.x, at.y, at.z), colour);

// A young fern frond standing up from (x, z), its tip curled over toward `way`.
function frond(x: number, z: number, tall: number, way: 1 | -1): BufferGeometry {
  const points = [new Vector3(x, 0, z), new Vector3(x - 0.04 * way, tall * 0.55, z)];
  const curl = tall * 0.24;
  for (let k = 0; k <= 7; k += 1) {
    const turn = Math.PI - (k / 7) * Math.PI * 1.9;
    const round = curl * (1 - k * 0.095);
    points.push(new Vector3(x + way * (curl + Math.cos(turn) * round), tall - curl + Math.sin(turn) * round, z));
  }
  return coloured(new TubeGeometry(new CatmullRomCurve3(points), 26, 0.042, 6), FERN);
}

// A leaf lying along +z from its stalk at 0, pointed at its tip, its sides a little raised from its midrib.
function leaf(long: number, wide: number, colour: string): BufferGeometry {
  const [out, colours]: [number[], number[]] = [[], []];
  const sides = [0, 0.75, 1, 0.8, 0];
  const point = (k: number, side: number): Vector3 => new Vector3((side * sides[k]! * wide) / 2, Math.abs(side) * 0.05 - 0.04 * (k / 4) ** 2, (k / 4) * long);
  const [light, dark] = [new Color(colour), new Color(colour).multiplyScalar(0.88)];
  for (let k = 0; k < 4; k += 1) {
    for (const side of [-1, 1]) {
      const [a, b, c, d] = [point(k, 0), point(k + 1, 0), point(k, side), point(k + 1, side)];
      for (const p of side > 0 ? [a, b, c, c, b, d] : [a, c, b, c, d, b]) {
        out.push(p.x, p.y, p.z);
        const tint = side > 0 ? light : dark;
        colours.push(tint.r, tint.g, tint.b);
      }
    }
  }
  return solid(out, colours);
}

// As `coloured` gives, from its own corners and their colours.
function solid(corners: number[], colours: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(corners, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  geometry.setAttribute("sway", new Float32BufferAttribute(new Array<number>(corners.length / 3).fill(0), 1));
  geometry.computeVertexNormals();
  return geometry;
}

// The blanket, patched of petals: from her chin to past her feet, over her and down at its edges.
function blanketGeometry(): BufferGeometry {
  const [from, long, wide, across, down] = [-0.25, 0.97, 0.74, 5, 3];
  const at = (i: number, j: number): Vector3 => {
    const [u, v] = [i / across, (j / down) * 2 - 1];
    const scallop = (j === 0 || j === down) && i % 2 === 1 ? 0.03 : 0;
    return new Vector3(from + long * u, 0.32 + 0.12 * (1 - v * v) * (1 - 0.35 * u), BED_AT + v * (wide / 2 + scallop));
  };
  const [out, colours]: [number[], number[]] = [[], []];
  for (let i = 0; i < across; i += 1) {
    for (let j = 0; j < down; j += 1) {
      const tint = new Color(i === 0 ? PILLOW : PETALS[(i * 3 + j * 2) % PETALS.length]!);
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
      for (const p of [a, c, b, b, c, d]) {
        out.push(p.x, p.y, p.z);
        colours.push(tint.r, tint.g, tint.b);
      }
    }
  }
  return solid(out, colours);
}

function bedGeometry(): BufferGeometry {
  const [back, front] = [BED_AT - 0.36, BED_AT + 0.36];
  return mergeGeometries([
    log(new Vector3(-0.8, 0.13, front), new Vector3(0.84, 0.13, front), 0.1, BARK[0]),
    log(new Vector3(-0.8, 0.15, back), new Vector3(0.84, 0.15, back), 0.1, BARK[2]),
    log(new Vector3(-0.76, 0.13, back), new Vector3(-0.76, 0.13, front), 0.09, BARK[1]),
    log(new Vector3(0.8, 0.13, back), new Vector3(0.8, 0.13, front), 0.09, BARK[1]),
    ball(0.5, MOSS, new Vector3(0.02, 0.16, BED_AT), 1.56, 0.32, 0.72),
    ball(0.24, PILLOW, new Vector3(-0.47, 0.3, BED_AT), 0.95, 0.42, 1.1),
    frond(-0.86, back, 0.86, 1),
    frond(-0.86, front, 0.68, 1),
    frond(0.9, back, 0.52, -1),
    frond(0.9, front, 0.44, -1),
  ]);
}

function postsGeometry(): BufferGeometry {
  const posts = ([[-1.02, FRONT, 0], [1.02, FRONT, 1], [-1.02, -0.52, 2], [1.02, -0.52, 3]] as const).map(([x, z, k]) => log(new Vector3(x * 1.03, 0, z), new Vector3(x, EAVE.y + 0.06, z), 0.075, BARK[k]));
  return mergeGeometries([...posts, log(new Vector3(-1.12, EAVE.y, FRONT), new Vector3(1.12, EAVE.y, FRONT), 0.06, BARK[3]), log(new Vector3(-1.12, EAVE.y, -0.52), new Vector3(1.12, EAVE.y, -0.52), 0.06, BARK[3])]);
}

function roofGeometry(): BufferGeometry {
  const random = mulberry32(51);
  const parts: BufferGeometry[] = [];
  const pitch = Math.atan2(RIDGE - EAVE.y, EAVE.z);
  const slope = Math.hypot(RIDGE - EAVE.y, EAVE.z);
  // Under the leaves, so no light comes through between them.
  const under = (z: number): number[] => {
    const [l, r, e] = [-HALF_WIDE + 0.03, HALF_WIDE - 0.03, EAVE.y - 0.01];
    const [a, b, c, d] = [[l, e, z], [r, e, z], [l, RIDGE - 0.03, 0], [r, RIDGE - 0.03, 0]] as const;
    return (z > 0 ? [a, b, c, c, b, d] : [a, c, b, c, d, b]).flat();
  };
  const dark = new Color("#4f7339");
  for (const z of [EAVE.z - 0.04, -EAVE.z]) parts.push(solid(under(z), Array.from({ length: 6 }, () => [dark.r, dark.g, dark.b]).flat()));
  const ROWS = 4;
  for (const way of [1, -1]) {
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      const many = 7 + (row % 2);
      for (let k = 0; k < many; k += 1) {
        const x = ((k + 0.5) / many - 0.5) * 2 * (HALF_WIDE + 0.02) + (random() - 0.5) * 0.06;
        const long = 0.5 + random() * 0.08;
        const one = leaf(long, 0.4 + random() * 0.05, LEAVES[Math.floor(random() * LEAVES.length)]!);
        one.rotateY((random() - 0.5) * 0.3).rotateX(pitch - 0.1).translate(0, 0.03 + 0.012 * (k % 2), 0);
        const down = (row / ROWS) * slope * 0.94;
        one.translate(x, RIDGE - Math.sin(pitch) * down, Math.cos(pitch) * down);
        if (way < 0) one.rotateY(Math.PI);
        parts.push(one);
      }
    }
  }
  // Moss along its ridge, and a flower or two that have come up in it.
  for (let k = 0; k < 9; k += 1) parts.push(ball(0.11 + random() * 0.035, k % 3 === 1 ? LEAVES[3] : MOSS, new Vector3((k / 8 - 0.5) * 2.16, RIDGE + 0.03, 0), 1.3, 0.75, 1));
  for (const [x, z] of [[-0.62, 0.1], [0.3, 0.12], [0.44, 0.08]] as const) parts.push(ball(0.055, PETALS[1], new Vector3(x, RIDGE + 0.12, z)));
  return mergeGeometries(parts);
}

// The leaf over her bed, one stalk and blade bent afresh as it comes: bend(share, seconds) shapes it, and gives where its tip is.
function bendingLeaf(): { geometry: BufferGeometry; bend(share: number, seconds: number): Vector3 } {
  const [stalkCorners, across] = [STALK_RINGS * STALK_SIDES, BLADE_SIDES + 1];
  const many = stalkCorners + BLADE_ROWS * across;
  const position = new Float32BufferAttribute(new Float32Array(many * 3), 3);
  const colours: number[] = [];
  const faces: number[] = [];
  const [stem, blade, rib, vein] = [new Color("#93b661"), new Color("#7fae55"), new Color("#c6dc92"), new Color("#93c068")];
  for (let k = 0; k < stalkCorners; k += 1) colours.push(stem.r, stem.g, stem.b);
  for (let row = 0; row < BLADE_ROWS; row += 1) {
    for (let k = 0; k < across; k += 1) {
      const side = Math.abs((k / BLADE_SIDES) * 2 - 1);
      // Its veins run out and forward from the rib.
      const tint = side < 0.01 ? rib : (row + BLADE_ROWS - Math.round(side * 3)) % 3 === 0 ? vein : blade;
      colours.push(tint.r, tint.g, tint.b);
    }
  }
  for (let ring = 0; ring + 1 < STALK_RINGS; ring += 1) {
    for (let k = 0; k < STALK_SIDES; k += 1) {
      const [a, b] = [ring * STALK_SIDES + k, ring * STALK_SIDES + ((k + 1) % STALK_SIDES)];
      faces.push(a, b, a + STALK_SIDES, b, b + STALK_SIDES, a + STALK_SIDES);
    }
  }
  for (let row = 0; row + 1 < BLADE_ROWS; row += 1) {
    for (let k = 0; k < BLADE_SIDES; k += 1) {
      const a = stalkCorners + row * across + k;
      faces.push(a, a + 1, a + across, a + 1, a + across + 1, a + across);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  geometry.setIndex(faces);

  const ahead = new Vector3(Math.cos(LEAF.way), 0, Math.sin(LEAF.way));
  const beside = new Vector3(-Math.sin(LEAF.way), 0, Math.cos(LEAF.way));
  const [at, along, out, corner] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  return {
    geometry,
    bend(share, seconds) {
      const size = least(smooth(share / 0.55));
      const bows = smooth((share - 0.3) / 0.7);
      // Never quite still, and the rain on it is felt.
      const sways = 0.03 * Math.sin(seconds * 1.1) + 0.012 * Math.sin(seconds * 4.3);
      // How far over it leans, from upright, this share of the way along it: nodding a little as it comes, and at last right over.
      const leans = (t: number): number => (0.1 + 0.35 * t * t) * (1 - bows) + (0.12 + 1.62 * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.5) ** 1.4) * bows + sways * t;
      const all = LEAF.stalk + LEAF.long;
      at.set(LEAF.x, 0, LEAF.z);
      const step = (from: number, to: number): void => {
        const lean = leans((from + to) / 2 / all);
        along.set(0, Math.cos(lean), 0).addScaledVector(ahead, Math.sin(lean));
        out.set(0, Math.sin(lean), 0).addScaledVector(ahead, -Math.cos(lean));
        at.addScaledVector(along, (to - from) * size);
      };
      for (let ring = 0; ring < STALK_RINGS; ring += 1) {
        const so = (ring / (STALK_RINGS - 1)) * LEAF.stalk;
        step(ring === 0 ? 0 : ((ring - 1) / (STALK_RINGS - 1)) * LEAF.stalk, so);
        const thick = (0.062 - 0.028 * (so / LEAF.stalk)) * size;
        for (let k = 0; k < STALK_SIDES; k += 1) {
          const turn = (k / STALK_SIDES) * Math.PI * 2;
          corner.copy(at).addScaledVector(beside, Math.cos(turn) * thick).addScaledVector(out, Math.sin(turn) * thick);
          position.setXYZ(ring * STALK_SIDES + k, corner.x, corner.y, corner.z);
        }
      }
      // Folded in as it comes up, and open once it is over her.
      const opens = 0.3 + 0.7 * smooth((share - 0.2) / 0.5);
      for (let row = 0; row < BLADE_ROWS; row += 1) {
        const t = row / (BLADE_ROWS - 1);
        if (row > 0) step(LEAF.stalk + ((row - 1) / (BLADE_ROWS - 1)) * LEAF.long, LEAF.stalk + t * LEAF.long);
        const half = (LEAF.wide / 2) * size * Math.sin(Math.PI * t ** 0.62) ** 0.75;
        for (let k = 0; k < across; k += 1) {
          const v = (k / BLADE_SIDES) * 2 - 1;
          // Its sides hang a little lower than its rib, so it sheds the rain.
          corner.copy(at).addScaledVector(beside, v * half * opens).addScaledVector(out, -(v * v) * half * (0.24 + 0.7 * (1 - opens)) + (v === 0 ? 0.012 : 0));
          position.setXYZ(stalkCorners + row * across + k, corner.x, corner.y, corner.z);
        }
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      return at;
    },
  };
}

export function buildHome(meadowSize: number): Home {
  const [elevation, azimuth] = [(ELEVATION_DEGREES * Math.PI) / 180, (AZIMUTH_DEGREES * Math.PI) / 180];
  // In its own frame: the way to the camera, and square to it.
  const toCamera = new Vector3(0, Math.sin(elevation), Math.cos(elevation));
  const facing = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -elevation);

  const standing = new MeshLambertMaterial({ vertexColors: true });
  const leafy = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const casts = (mesh: Mesh): Mesh => {
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const glowing = (colour: Color): MeshBasicMaterial => new MeshBasicMaterial({ color: colour.clone() });

  const bed = new Group();
  // Hung from its foot, so it lies folded there till it is drawn up.
  const FOOT = 0.72;
  const blanket = new Mesh(blanketGeometry().translate(-FOOT, 0, 0), leafy);
  blanket.receiveShadow = true;
  bed.add(casts(new Mesh(bedGeometry(), standing)), blanket);

  const roof = new Group();
  const posts = casts(new Mesh(postsGeometry(), standing));
  const leaves = casts(new Mesh(roofGeometry(), leafy));
  leaves.geometry.translate(0, -EAVE.y, 0);
  leaves.position.y = EAVE.y;
  roof.add(posts, leaves);

  // Each flat thing on the front wall a hair before the last.
  let layer = FRONT + 0.12;
  const flat = (drawn: Shape, colour: string, x = 0, y = 0): BufferGeometry => coloured(new ShapeGeometry(drawn, 16), colour).translate(x, y, (layer += 0.006));
  const round = (wide: number, tall: number): BufferGeometry => new CircleGeometry(1, 28).scale(wide, tall, 1);
  const planks = Array.from({ length: 10 }, (_, k) => coloured(new CylinderGeometry(0.112, 0.118, EAVE.y, 7).translate((k - 4.5) * 0.222, EAVE.y / 2, FRONT), BARK[(k * 7) % 4]!));
  const sides = [-1, 1].map((way) => coloured(new BoxGeometry(0.1, EAVE.y, 1.1).translate(way * 1.06, EAVE.y / 2, 0.06), BARK[0]));
  const chimney = [log(new Vector3(0.7, 1.7, -0.25), new Vector3(0.74, 2.42, -0.25), 0.1, BARK[2]), coloured(new CylinderGeometry(0.15, 0.13, 0.07, 9).translate(0.74, 2.44, -0.25), BARK[3])];
  const walls = new Group();
  const shell = casts(new Mesh(mergeGeometries([...planks, ...sides, ...chimney]), standing));
  // Her door and her window, on the wall.
  const front = new Group();
  const { across: doorX } = DOOR_AT;
  const fittings = new Mesh(
    mergeGeometries([
      flat(arch(0.37, 1.24), FRAME, doorX),
      coloured(round(WINDOW.wide + 0.075, WINDOW.tall + 0.085), FRAME).translate(WINDOW.x, WINDOW.y, (layer += 0.006)),
      ball(0.2, STONE, new Vector3(doorX, 0.02, FRONT + 0.3), 1.9, 0.28, 0.9),
      // A box of flowers under the window.
      coloured(new BoxGeometry(0.66, 0.12, 0.13).translate(WINDOW.x, 0.36, FRONT + 0.17), BARK[3]),
      ...[-0.24, -0.08, 0.09, 0.25].map((x, k) => ball(0.075, PETALS[k]!, new Vector3(WINDOW.x + x, 0.47 + 0.02 * (k % 2), FRONT + 0.17))),
      ...[-0.16, 0.01, 0.17].map((x) => ball(0.07, LEAVES[1], new Vector3(WINDOW.x + x, 0.43, FRONT + 0.19))),
    ]),
    standing,
  );
  const hall = new Mesh(new ShapeGeometry(arch(0.3, 1.14), 16).translate(doorX, 0, (layer += 0.006)), glowing(WARM));
  // The door, hung at its left side.
  const door = new Mesh(
    mergeGeometries([
      flat(arch(0.3, 1.14), DOOR, 0.3),
      ...[0.19, 0.4].map((x) => flat(shape([[x - 0.01, 0.02], [x + 0.01, 0.02], [x + 0.01, 1.07], [x - 0.01, 1.07]]), DOOR_DARK)),
      ball(0.04, KNOB, new Vector3(0.5, 0.5, layer + 0.02)),
    ]),
    standing,
  );
  door.position.x = doorX - 0.3;
  const glows = (layer += 0.006);
  const window = new Mesh(round(WINDOW.wide, WINDOW.tall).translate(WINDOW.x, WINDOW.y, (layer += 0.006)), glowing(PANE_BY_DAY));
  // Her head and her two bunches of hair, asleep on the sill: the shape she is known by.
  const hair = (way: number): BufferGeometry => new CircleGeometry(0.085, 14).scale(0.8, 1.45, 1).translate(0.15 * way, -0.06, 0);
  const sleeper = new Mesh(mergeGeometries([new CircleGeometry(0.135, 22).scale(1, 1.25, 1), hair(-1), hair(1)]), new MeshBasicMaterial({ color: SPIRIT_COLOURS.shadow }));
  sleeper.position.set(WINDOW.x, 0, (layer += 0.006));
  // The wall is seen from above, and shorter for it: she is not to look squashed.
  sleeper.scale.y = 1.4;
  const bars = new Mesh(mergeGeometries([flat(shape([[-0.014, -WINDOW.tall], [0.014, -WINDOW.tall], [0.014, WINDOW.tall], [-0.014, WINDOW.tall]]), FRAME, WINDOW.x, WINDOW.y), flat(shape([[-WINDOW.wide, -0.016], [WINDOW.wide, -0.016], [WINDOW.wide, 0.016], [-WINDOW.wide, 0.016]]), FRAME, WINDOW.x, WINDOW.y)]), standing);
  front.add(fittings, hall, door, window, sleeper, bars);
  walls.add(shell, front);

  const bells = new InstancedMesh(new CylinderGeometry(0.025, 0.075, 0.12, 8), new MeshBasicMaterial(), BELLS.length);
  // The glow round it, on her bed or before its window, and her own light rising.
  const halo = new Mesh(softRound(1.15), new MeshBasicMaterial({ color: WARM, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  halo.renderOrder = 1;
  const motes = new InstancedMesh(softRound(0.085), new MeshBasicMaterial({ color: HER_LIGHT, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }), MOTES);
  motes.renderOrder = 3;
  bells.frustumCulled = motes.frustumCulled = false;

  const bending = bendingLeaf();
  const leafOver = casts(new Mesh(bending.geometry, leafy));
  // Off its tip, once it is over her.
  const drops = new InstancedMesh(new IcosahedronGeometry(0.032, 1).scale(1, 1.5, 1), new MeshBasicMaterial({ color: "#cfe4ea" }), DROPS);
  leafOver.frustumCulled = drops.frustumCulled = false;

  const group = new Group();
  group.add(bed, roof, walls, bells, halo, motes, leafOver, drops);
  group.rotation.y = azimuth;
  group.visible = false;
  const [matrix, at, size, upright, tint] = [new Matrix4(), new Vector3(), new Vector3(), new Quaternion(), new Color()];
  let stands: HomeLook | undefined;
  const half = meadowSize / 2;
  return {
    group,
    bed,
    roof,
    walls,
    door,
    window,
    sleeper,
    motes,
    leaf: leafOver,
    update(look, seconds = 0) {
      stands = look;
      group.visible = look !== undefined && look.grown > 0;
      if (look === undefined || !group.visible) return;
      const { x, y, floor, grown, open = 0, lit = 0, inside = 0, covered = 0, leaf: comes = 0 } = look;
      group.position.set(x - half, floor, y - half);
      const [first, second, third] = [grown, grown - 1, grown - 2].map((share) => Math.min(1, Math.max(0, share))) as [number, number, number];
      // The bed swells up out of the ground, and its blanket opens last.
      bed.visible = true;
      bed.scale.set(least(pops(first / 0.8)), least(pops(first / 0.9)), least(pops(first / 0.8)));
      const drawn = pops((first - 0.7) / 0.3) * (0.3 + 0.7 * covered);
      blanket.position.set(FOOT, 0, 0).addScaledVector(toCamera, BLANKET_NEARER * covered);
      blanket.scale.set(least(drawn), 1, 1);
      // The trunks grow up, and then the leaves open out over them.
      roof.visible = second > 0;
      posts.scale.set(1, least(pops(second / 0.55)), 1);
      const opens = pops((second - 0.45) / 0.55);
      leaves.visible = opens > 0;
      leaves.scale.set(least(opens), least(opens), least(opens));
      // The walls grow up under it, then the door and the window come.
      walls.visible = third > 0;
      shell.scale.set(1, least(smooth(third / 0.6)), 1);
      const fits = pops((third - 0.55) / 0.45);
      front.visible = fits > 0;
      front.scale.set(1, least(fits), 1);

      door.scale.x = 1 - 0.82 * open;
      hall.visible = open > 0;
      (window.material as MeshBasicMaterial).color.copy(PANE_BY_DAY).lerp(WARM, lit);
      sleeper.visible = inside > 0;
      sleeper.position.y = WINDOW.y - 0.4 + 0.36 * inside + 0.012 * Math.sin(seconds * 1.75);
      sleeper.rotation.z = 0.2 + 0.05 * Math.sin(seconds * 0.6);

      BELLS.forEach(([bx, by, bz, since], k) => {
        const came = smooth((grown - since + 0.15) / 0.15);
        const lights = smooth(lit * 2.2 - k * 0.25);
        upright.setFromAxisAngle(at.set(0, 0, 1), 0.13 * Math.sin(seconds * 1.3 + k * 1.9));
        bells.setMatrixAt(k, matrix.compose(at.set(bx, by, bz), upright, size.setScalar(least(came * (1 + 0.12 * lights)))));
        // Like a lamp, never quite still.
        bells.setColorAt(k, tint.copy(BELL_BY_DAY).multiplyScalar(0.75).lerp(WARM, lights * (0.95 + 0.05 * Math.sin(seconds * 3.1 + k * 2))));
      });
      bells.instanceMatrix.needsUpdate = bells.instanceColor!.needsUpdate = true;

      leafOver.visible = comes > 0;
      drops.visible = comes > 0.9;
      if (leafOver.visible) {
        const tip = bending.bend(comes, seconds);
        for (let k = 0; drops.visible && k < DROPS; k += 1) {
          // It swells at the tip, and falls.
          const age = (seconds / 2.6 + k / DROPS) % 1;
          const falls = Math.max(0, age - 0.6) * 2.6;
          const down = tip.y - 0.03 - 3.2 * falls * falls;
          drops.setMatrixAt(k, matrix.compose(at.set(tip.x, Math.max(0, down), tip.z), upright.identity(), size.setScalar(least(down > 0 ? Math.min(1, age / 0.5) : 0))));
        }
        drops.instanceMatrix.needsUpdate = true;
      }

      halo.visible = lit > 0;
      (halo.material as MeshBasicMaterial).opacity = 0.34 * lit * (1 + 0.04 * Math.sin(seconds * 2.3) + 0.02 * Math.sin(seconds * 5.1));
      if (third > 0) {
        // On the wall behind the window, so that it never washes out who is in it.
        halo.quaternion.identity();
        halo.position.set(WINDOW.x, WINDOW.y, glows);
      } else {
        halo.quaternion.copy(facing);
        halo.position.set(-0.3, 0.4, BED_AT).addScaledVector(toCamera, 0.5);
      }

      // Her own light, while she sleeps in it: a mote with each breath, up out of her bed or her chimney.
      const asleep = Math.max(inside, covered) * lit;
      motes.visible = asleep > 0;
      if (motes.visible) {
        for (let k = 0; k < MOTES; k += 1) {
          const age = (seconds / MOTE_SECONDS + k / MOTES) % 1;
          const sways = Math.sin(seconds * 0.9 + k * 2.4) * (0.06 + 0.3 * age);
          if (third > 0) at.set(0.74 + sways, 2.5 + MOTE_RISES * 0.6 * age, -0.25);
          else at.set(-0.35 + 0.6 * ((k * 0.618) % 1) + sways, 0.45 + MOTE_RISES * age, BED_AT + 0.75);
          const bright = Math.sin(Math.PI * Math.min(1, age * 1.02)) * asleep * (0.75 + 0.5 * ((k * 0.37) % 1));
          motes.setMatrixAt(k, matrix.compose(at, facing, size.setScalar(least(bright))));
        }
        motes.instanceMatrix.needsUpdate = true;
      }
    },
    covers(x, y) {
      if (stands === undefined || !group.visible) return undefined;
      const [dx, dy] = [x - stands.x, y - stands.y];
      const [across, down] = [(dx - dy) * Math.SQRT1_2, (dx + dy) * Math.SQRT1_2];
      return down > 0 && down < 1.6 && Math.abs(across) < HALF_WIDE + 0.2 ? SHE_NEARER[stands.grown > 2 ? "house" : "bed"] : undefined;
    },
  };
}

const least = (share: number): number => Math.max(1e-3, share);
const smooth = (t: number): number => {
  const at = Math.min(1, Math.max(0, t));
  return at * at * (3 - 2 * at);
};
// From nothing at 0 to all of it at 1, a little over it on the way.
function pops(t: number): number {
  const at = Math.min(1, Math.max(0, t));
  return at * at * (3 - 2 * at) + 0.14 * Math.sin(Math.PI * at) * at;
}

// A round of light, full in its middle and gone at its rim.
function softRound(radius: number): BufferGeometry {
  const geometry = new CircleGeometry(radius, 28);
  const colour = new Float32Array(geometry.getAttribute("position").count * 4).fill(1);
  for (let i = 1; i < colour.length / 4; i += 1) colour[i * 4 + 3] = 0;
  geometry.setAttribute("color", new BufferAttribute(colour, 4));
  return geometry;
}
