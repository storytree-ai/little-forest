// What it is for on the screen: contract_57d65aa4c8f6 (docs/screen-language.md, ADR-0058).
import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";

import type { TimeOfDay } from "@little-forest/meadow/day";

import { moodLevel, nightfall } from "./forest-mood.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";

// The night sky (ADR-0044 D6, ADR-0048 D1): for the short night a crescent moon hangs high in the corner, and a few
// stars twinkle softly along the top of her screen, so night is plainly night, and friendly. The stars are out only over a
// forest that is well: a sick one's night has the moon alone. Rain clouds hide them all. They glow by themselves, whatever
// the light on the ground. They are of the sun's family (weather.ts): small, blunt and soft, paler toward the middle and thinning
// to nothing at the rim, so the forest is seen round them and through the moon's glow.

const HEIGHT = 7;
const STARS = 16;
const FADE_CLOUDS = 0.5;
// Along the top of the screen, in cells to its right and up it from its middle: where the moon hangs, and the band of stars.
const MOON = [6.6, 4.9] as const;
// How far down the screen an event's bars push it, in cells.
const LOWER = 0.9;
const [BAND_LEFT, BAND_WIDE, BAND_LOW, BAND_HIGH] = [-8, 13, 4, 6.4];
// The crescent, in cells: how far its round back is from its middle; the round hollow in it, how big and how far off that
// middle; half how thick its blunt tips are; how far its rim takes to thin away; and how far it leans.
const [MOON_ROUND, HOLLOW, HOLLOW_OFF, MOON_TIP, MOON_RIM, MOON_LEANS] = [0.66, 0.52, 0.31, 0.04, 0.05, -0.5];
const [MOON_PALE, MOON_WARM] = ["#fffbea", "#f8dc8c"];
// Its glow, behind its thickest part: how far that is from its middle, how far it reaches, and how plain it is at its middle.
const [GLOW_BACK, GLOW_REACH, GLOW_PLAIN] = [0.34, 0.95, 0.55];
// A star: how many round points it has, how far in it dips between them, and how much of its size its rim is.
const [STAR_POINTS, STAR_DIPS, STAR_RIM] = [5, 0.52, 0.2];
const [STAR_PALE, STAR_WARM] = ["#fffdf2", "#ffe9a6"];

// A flat soft shape, laid out as ribs: each goes from a point on the shape's spine, along `turn`, `long` to its outline.
interface Rib {
  readonly from: readonly [number, number];
  readonly turn: number;
  readonly long: number;
}
// A line round the shape: `along` its ribs (0 the spine, 1 the outline) and `past` that, in cells, this colour and this plain.
interface Ring {
  readonly along: number;
  readonly past?: number;
  readonly colour: string;
  readonly plain: number;
}

// The ribs, in order all the way round, skinned from each ring to the next.
function soft(ribs: readonly Rib[], rings: readonly Ring[]): BufferGeometry {
  const [at, colours, faces]: [number[], number[], number[]] = [[], [], []];
  rings.forEach(({ along, past = 0, colour, plain }, ring) => {
    const { r, g, b } = new Color(colour);
    ribs.forEach(({ from: [x, y], turn, long }, k) => {
      const out = along * long + past;
      at.push(x + Math.cos(turn) * out, y + Math.sin(turn) * out, 0);
      colours.push(r, g, b, plain);
      if (ring === 0) return;
      const [here, next] = [ring * ribs.length + k, ring * ribs.length + ((k + 1) % ribs.length)];
      faces.push(here - ribs.length, here, next, here - ribs.length, next, next - ribs.length);
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(colours), 4));
  return geometry.setIndex(faces);
}

// Ribs all round one middle, each as long as `long` says at its turn.
const round = (count: number, long: (turn: number) => number): Rib[] =>
  Array.from({ length: count }, (_, k) => (k * 2 * Math.PI) / count).map((turn) => ({ from: [0, 0], turn, long: long(turn) }));

// The crescent's ribs: out along its round back, round one blunt tip, back along its hollow, and round the other.
function crescent(): Rib[] {
  const [ALONG, TIP] = [28, 6];
  // It ends at the turn where the hollow comes this near its back.
  const near = MOON_ROUND - 2 * MOON_TIP;
  const tip = Math.acos((near ** 2 + HOLLOW_OFF ** 2 - HOLLOW ** 2) / (2 * near * HOLLOW_OFF));
  const rib = (t: number, turned: number): Rib => {
    const turn = tip + t * 2 * (Math.PI - tip);
    const hollow = HOLLOW_OFF * Math.cos(turn) + Math.sqrt(HOLLOW ** 2 - (HOLLOW_OFF * Math.sin(turn)) ** 2);
    const long = (MOON_ROUND - hollow) / 2;
    return { from: [Math.cos(turn) * (MOON_ROUND - long), Math.sin(turn) * (MOON_ROUND - long)], turn: turn + turned, long };
  };
  const steps = (count: number): number[] => Array.from({ length: count }, (_, k) => k / count);
  return [
    ...steps(ALONG).map((t) => rib(t, 0)),
    ...steps(TIP).map((t) => rib(1, Math.PI * t)),
    ...steps(ALONG).map((t) => rib(1 - t, Math.PI)),
    ...steps(TIP).map((t) => rib(0, Math.PI * (1 + t))),
  ];
}

export interface NightSky {
  readonly group: Group;
  readonly moon: Group;
  readonly stars: InstancedMesh;
  // Draws it at this many seconds of real time, this time of day, over a forest of this health and this much of a rainy sky
  // (0 to 1), above what the camera looks at; as big and as high on the screen however much `nearer` an event brings the camera, and
  // `lower` down it, 0 to 1, clear of the event's bars.
  update(seconds: number, time: TimeOfDay, health: number, overcast: number, looking?: { readonly x: number; readonly y?: number; readonly z: number }, nearer?: number, lower?: number): void;
}

export function buildNightSky(): NightSky {
  const group = new Group();
  const [elevation, azimuth] = [(ELEVATION_DEGREES * Math.PI) / 180, (AZIMUTH_DEGREES * Math.PI) / 180];
  const toCamera = new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
  const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  const up = toCamera.clone().cross(right);
  const facing = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, toCamera));
  // The point HEIGHT over the ground seen there on the screen.
  const onScreen = (x: number, y: number): Vector3 => {
    const at = right.clone().multiplyScalar(x).addScaledVector(up, y);
    return at.addScaledVector(toCamera, (HEIGHT - at.y) / toCamera.y);
  };

  const moon = new Group();
  const lit = () => new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const [glow, face, shine] = [lit(), lit(), lit()];
  // Its glow thins evenly from the middle to nothing, with no edge to see.
  const glowing = [0, 0.2, 0.4, 0.6, 0.8, 1].map((along) => ({ along, colour: MOON_WARM, plain: GLOW_PLAIN * (1 - along * along) ** 2 }));
  const halo = new Mesh(soft(round(32, () => GLOW_REACH), glowing).translate(-GLOW_BACK, 0, 0).rotateZ(MOON_LEANS), glow);
  const horned = new Mesh(
    soft(crescent(), [
      { along: 0, colour: MOON_PALE, plain: 1 },
      { along: 1, colour: MOON_WARM, plain: 1 },
      { along: 1, past: MOON_RIM, colour: MOON_WARM, plain: 0 },
    ]).rotateZ(MOON_LEANS),
    face,
  );
  horned.renderOrder = 1;
  moon.add(halo, horned);
  moon.quaternion.copy(facing);
  moon.position.copy(onScreen(...MOON));

  // Round points each, scattered evenly over their band (a low-discrepancy spread, the same every night).
  const point = round(STAR_POINTS * 8, (turn) => (1 - STAR_RIM) * (1 - (1 - STAR_DIPS) * (0.5 - 0.5 * Math.cos(STAR_POINTS * (turn - Math.PI / 2)))));
  const star = soft(point, [
    { along: 0, colour: STAR_PALE, plain: 1 },
    { along: 1, colour: STAR_WARM, plain: 1 },
    { along: 1, past: STAR_RIM, colour: STAR_WARM, plain: 0 },
  ]);
  const stars = new InstancedMesh(star, shine, STARS);
  stars.frustumCulled = false;
  const starAt = Array.from({ length: STARS }, (_, k) =>
    onScreen(BAND_LEFT + BAND_WIDE * ((k * 0.754877666 + 0.3) % 1), BAND_LOW + (BAND_HIGH - BAND_LOW) * ((k * 0.569840291 + 0.6) % 1)),
  );
  group.add(moon, stars);
  group.visible = false;

  const [matrix, scale] = [new Matrix4(), new Vector3()];
  return {
    group,
    moon,
    stars,
    update(seconds, time, health, overcast, looking = { x: 0, z: 0 }, nearer = 1, lower = 0) {
      const out = nightfall(time) * Math.max(0, 1 - overcast / FADE_CLOUDS);
      group.visible = out > 0;
      if (!group.visible) return;
      group.scale.setScalar(1 / nearer);
      group.position.set(looking.x, looking.y ?? 0, looking.z).addScaledVector(up, (-LOWER * lower) / nearer);
      face.opacity = out;
      glow.opacity = out;
      const starry = out * moodLevel(health);
      stars.visible = starry > 0;
      if (!stars.visible) return;
      shine.opacity = starry;
      starAt.forEach((at, k) => {
        const twinkle = 0.12 + 0.06 * (k % 3) + 0.03 * Math.sin(seconds * 1.6 + k * 2.4);
        stars.setMatrixAt(k, matrix.compose(at, facing, scale.setScalar(twinkle)));
      });
      stars.instanceMatrix.needsUpdate = true;
    },
  };
}
