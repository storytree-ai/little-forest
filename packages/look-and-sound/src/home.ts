import { AdditiveBlending, BufferAttribute, type BufferGeometry, CircleGeometry, Color, Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Shape, ShapeGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { SPIRIT_COLOURS } from "./forest-spirit.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";
import { coloured } from "./shapes.ts";

// Her home tree (ADR-0048 D3, D4; Mick, voice.note_3a2a66eb6b7e: "maybe she finds a tree magics it into her home"): a little door
// at the foot of whichever tree it is, in a swell of its own trunk, and a round window over it. They face the camera, as the
// flattened trees do, and stay by day; by night the window glows, and while she sleeps her own small shadow is in it, safe inside.

// How far nearer the camera than the tree's foot each is drawn, in cells: over the boughs of the leafiest, the emblem tree, and she over
// them while she is before it. What stands before the tree has stepped aside (scenery.ts), so they cover nothing else.
const NEARER = { door: 1.75, window: 2.1 } as const;
export const SHE_NEARER = 2.5;
const BARK = "#7a5540";
const BARK_LIGHT = "#94694c";
const FRAME = "#c99a62";
const DOOR = "#b5563f";
const DOOR_DARK = "#8f3f31";
const KNOB = "#f2cf6b";
const STONE = "#b9b3a4";
const WARM = new Color("#ffd27a");
const PANE_BY_DAY = new Color("#7f9aa0");
const WINDOW_UP = 0.86;

export interface Home {
  readonly group: Group;
  readonly door: Mesh;
  readonly window: Mesh;
  readonly sleeper: Group;
  // Draws it at the foot of the tree at (x, y) in meadow cells, at this height, grown this far (0 none of it, to 1), its door this far
  // open and its window this brightly lit, she inside or not, at this many seconds of real time; or given none, not at all.
  update(at: { readonly x: number; readonly y: number; readonly floor: number } | undefined, seconds?: number, grown?: number, open?: number, lit?: number, inside?: number): void;
  // How much nearer the camera than her feet she is to be drawn at (x, y), if she stands before the door (forest-spirit.ts's before).
  covers(x: number, y: number): number | undefined;
}

type Point = readonly [number, number];
const shape = (points: readonly Point[]): Shape => {
  const drawn = new Shape();
  points.forEach(([x, y], k) => (k === 0 ? drawn.moveTo(x, y) : drawn.lineTo(x, y)));
  return drawn;
};
// A doorway: straight sides and a round top, this wide either way of its middle and this tall in all, its foot at `low`.
function arch(half: number, tall: number, low = 0): Shape {
  const drawn = new Shape();
  drawn.moveTo(-half, low);
  drawn.lineTo(half, low);
  drawn.lineTo(half, low + tall - half);
  drawn.absarc(0, low + tall - half, half, 0, Math.PI, false);
  drawn.closePath();
  return drawn;
}

export function buildHome(meadowSize: number): Home {
  const [elevation, azimuth] = [(ELEVATION_DEGREES * Math.PI) / 180, (AZIMUTH_DEGREES * Math.PI) / 180];
  const toCamera = new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
  const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  const up = toCamera.clone().cross(right);
  const facing = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, toCamera));

  // Each drawn over the last, a hair nearer.
  let layer = 0;
  const flat = (drawn: Shape, colour: string, x = 0, y = 0): BufferGeometry => coloured(new ShapeGeometry(drawn, 14), colour).translate(x, y, (layer += 0.004));
  const disc = (radius: number, colour: string, x: number, y: number): BufferGeometry => coloured(new CircleGeometry(radius, 20), colour).translate(x, y, (layer += 0.004));
  const lit = (): MeshLambertMaterial => new MeshLambertMaterial({ vertexColors: true });
  const glowing = (colour: Color): MeshBasicMaterial => new MeshBasicMaterial({ color: colour.clone() });

  const low = new Group();
  // The tree's own foot, swollen round the doorway, its roots spreading, and a flat stone before it.
  const bole = new Mesh(
    mergeGeometries([
      flat(shape([[-0.52, -0.13], [-0.38, -0.02], [-0.33, 0.2], [-0.3, 0.44], [-0.2, 0.62], [0, 0.7], [0.2, 0.62], [0.3, 0.44], [0.33, 0.2], [0.38, -0.02], [0.52, -0.13], [0.26, -0.17], [-0.26, -0.17]]), BARK),
      flat(shape([[-0.3, 0.1], [-0.27, 0.42], [-0.17, 0.59], [-0.05, 0.655], [-0.19, 0.5], [-0.245, 0.3]]), BARK_LIGHT),
      flat(shape([[-0.24, -0.2], [0.24, -0.2], [0.29, -0.15], [0.24, -0.1], [-0.24, -0.1], [-0.29, -0.15]]), STONE),
      flat(arch(0.225, 0.64, -0.12), FRAME),
    ]),
    lit(),
  );
  const hall = new Mesh(new ShapeGeometry(arch(0.18, 0.575, -0.12), 14).translate(0, 0, (layer += 0.004)), glowing(WARM));
  // The door, hung at its left side.
  const door = new Mesh(
    mergeGeometries([
      flat(arch(0.18, 0.575, -0.12), DOOR, 0.18),
      flat(shape([[-0.066, -0.12], [-0.054, -0.12], [-0.054, 0.435], [-0.066, 0.435]]), DOOR_DARK, 0.18),
      flat(shape([[0.054, -0.12], [0.066, -0.12], [0.066, 0.435], [0.054, 0.435]]), DOOR_DARK, 0.18),
      disc(0.028, KNOB, 0.29, 0.14),
    ]),
    lit(),
  );
  door.position.x = -0.18;
  low.add(bole, hall, door);

  const high = new Group();
  const frame = new Mesh(disc(0.2, FRAME, 0, 0), lit());
  const window = new Mesh(new CircleGeometry(0.155, 24).translate(0, 0, (layer += 0.004)), glowing(WARM));
  // Her head and her two bunches of hair, asleep on the sill: the shape she is known by.
  const sleeper = new Group();
  const shadow = new MeshBasicMaterial({ color: SPIRIT_COLOURS.shadow });
  const head = new Mesh(mergeGeometries([new CircleGeometry(0.066, 18), new CircleGeometry(0.04, 12).scale(0.8, 1.3, 1).translate(-0.075, -0.03, 0), new CircleGeometry(0.04, 12).scale(0.8, 1.3, 1).translate(0.075, -0.03, 0)]), shadow);
  sleeper.add(head);
  sleeper.position.z = layer += 0.004;
  // The bars of the window, over her.
  const bars = new Mesh(mergeGeometries([flat(shape([[-0.012, -0.16], [0.012, -0.16], [0.012, 0.16], [-0.012, 0.16]]), FRAME), flat(shape([[-0.16, -0.012], [0.16, -0.012], [0.16, 0.012], [-0.16, 0.012]]), FRAME)]), lit());
  // Its glow on the tree round it, and on the ground before the door.
  const halo = new Mesh(softRound(0.75), new MeshBasicMaterial({ color: WARM, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  // Behind the window, so that it never washes out who is in it.
  halo.position.z = 0;
  halo.renderOrder = 1;
  high.add(frame, window, sleeper, bars, halo);

  const group = new Group();
  group.add(low, high);
  for (const part of [low, high]) part.quaternion.copy(facing);
  group.visible = false;
  let stands: { x: number; y: number } | undefined;
  const half = meadowSize / 2;
  return {
    group,
    door,
    window,
    sleeper,
    update(at, seconds = 0, grown = 1, open = 0, light = 0, inside = 0) {
      stands = at;
      group.visible = at !== undefined && grown > 0;
      if (at === undefined || !group.visible) return;
      group.position.set(at.x - half, at.floor, at.y - half);
      // The door grows up out of the tree's foot, then the window opens over it, each a little past its size and back.
      const [first, then] = [pops(grown / 0.65), pops((grown - 0.35) / 0.65)];
      low.scale.setScalar(Math.max(1e-3, first));
      high.scale.setScalar(Math.max(1e-3, then));
      low.position.copy(toCamera).multiplyScalar(NEARER.door);
      high.position.copy(toCamera).multiplyScalar(NEARER.window).addScaledVector(up, WINDOW_UP);
      door.scale.x = 1 - 0.82 * open;
      hall.visible = open > 0;
      // Like a lamp, never quite still.
      const flicker = 1 + 0.03 * Math.sin(seconds * 2.3) + 0.02 * Math.sin(seconds * 5.1);
      window.material.color.copy(PANE_BY_DAY).lerp(WARM, light);
      (halo.material as MeshBasicMaterial).opacity = 0.5 * light * flicker;
      halo.visible = light > 0;
      sleeper.visible = inside > 0;
      sleeper.position.y = -0.17 + 0.11 * inside + 0.006 * Math.sin(seconds * 1.6);
      sleeper.rotation.z = 0.22;
    },
    covers(x, y) {
      if (stands === undefined || !group.visible) return undefined;
      const [dx, dy] = [x - stands.x, y - stands.y];
      const [across, down] = [(dx - dy) * Math.SQRT1_2, (dx + dy) * Math.SQRT1_2];
      return down > 0 && down < 1.8 && Math.abs(across) < 1 ? SHE_NEARER : undefined;
    },
  };
}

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
