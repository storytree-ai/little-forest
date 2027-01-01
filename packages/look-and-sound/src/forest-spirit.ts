import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Sphere,
  type Texture,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

import type { ArtKinds } from "./art-kinds.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";
import {
  between,
  CHASING_RUN,
  chasingPose,
  createTrail,
  DANCES,
  goingPose,
  hairAt,
  handAt,
  idlePose,
  IDLES,
  JOINTS,
  LAYERS,
  MOMENTS,
  noticing,
  PIECES,
  placePieces,
  type Piece,
  type Point,
  type Pose,
  posePiece,
  type SpiritDance,
  type SpiritIdle,
  type SpiritMoment,
  type View,
} from "./spirit-puppet.ts";

export { DANCES, MOMENTS, SLEEP_SECONDS, type SpiritDance, type SpiritIdle, type SpiritMoment, WAKES_BY, WAKES_FROM, WAKES_ROUND, wakesAlong } from "./spirit-puppet.ts";

// The forest spirit as drawn: the living shadow of a small girl (ADR-0040 D10). She is a shadow puppet: the art
// factory's flat outlines, cut at her joints, posed afresh every frame (spirit-puppet.ts), so she walks, runs and dances
// smoothly, her hair and skirt trailing. Her pieces are drawn together, in no light at all, to a small picture of her
// outline alone, and that picture stands in the forest square to the camera: so she is one soft-edged shadow, never a
// shaded figure, in the palette's spirit-shadow, thinning to dusk at her feet, with a thin halo of
// moonlight round her that finds her against the greens, the dirt and the trees' shade alike. Within it her hair, her dress,
// her arms and the natural outline of her featureless head are flat steps of her one violet, like layers of thin paper
// (ADR-0054). No blank mask, eyes, lights or mouth interrupts the silhouette her body makes.
export const SPIRIT_KIND = "spirit";
export const SPIRIT_VIEWS = ["stand", "side"] as const satisfies readonly View[];

// Her colours, the art factory's palette's own, kept equal by a test: her shadow, the halo round her, and its light.
export const SPIRIT_COLOURS = { shadow: "#4b4378", halo: "#b79be0", light: "#fdf6e3" } as const;
export const SHADES = { hair: 0.05, head: 0.14, dress: 0.12, limbs: 0.22 } as const;
// Drawn larger than her figure, so she is found at a glance: about a cell tall.
export const SPIRIT_SCALE = 1.5;
// The piece of her plane her picture holds, in cells of her figure: this far either way of her middle, and from below
// her feet up over her head at full stretch; and how many pixels it is across, about three to each of the screen's.
export const PICTURE = { half: 0.46, low: -0.08 } as const;
const PICTURE_PIXELS = 256;
// How much nearer the camera than her feet she is drawn, in cells.
export const FEET_NEARER = 0.3;
// How she leans back from the camera, in radians: as high as it looks down, so she lies square to its sight.
const LEAN_BACK = (ELEVATION_DEGREES * Math.PI) / 180;
// Going slower than the first she walks, faster than the second she runs, in cells a second (hands' trips: a tap close by
// is a walk, one across the glade a run); how far a double step takes her at each; and the most double steps a second her legs make.
const WALKS = 3;
const RUNS = 8;
// The longest a frame moves her on, in seconds, as hands' trips have it: a long gap never throws her hair about.
const LONGEST = 0.1;
const STRIDE = { walk: 0.45, run: 1.15 } as const;
const QUICKEST = { walk: 2.2, run: 3 } as const;
// How long she takes to pass from one thing she does to the next, in seconds.
const EASE = 0.32;
// And to turn round to an animal as it passes her, seen edge on half way, as a paper figure turns.
const TURNS = 0.3;

// What the game asks of her, whichever girl is drawn: the flat one here, or the one Mick locked (locked-girl.ts).
export interface ForestSpirit {
  readonly group: Group;
  // The picture of her standing in the forest, and the soft spot under her.
  readonly figure: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly shadow: Mesh;
  // Puts her at (x, y) in meadow cells at this many seconds of real time, running on her way somewhere or standing, or
  // dancing this dance or in this moment of an event, this far through it (0 to 1); or with none of
  // those, idling at this. With it, whatever else she is at.
  place(x: number, y: number, seconds: number, running: boolean, dance?: SpiritDance | SpiritMoment, through?: number, idling?: SpiritIdling, also?: SpiritAlso): void;
  // Where in the scene her nearer hand is, written into `out`: for a butterfly to come to.
  hand(out: Vector3): Vector3;
  // And where the top of her hair is: for a bee to settle on.
  hair(out: Vector3): Vector3;
  // Draws her this many cells nearer the camera than her feet: a little, unless she is before her home (home.ts).
  before(cells?: number): void;
}

export interface FlatSpirit extends ForestSpirit {
  // Each view's pieces as posed, two numbers a corner across and up her plane, and where each piece's corners start.
  readonly outline: Readonly<Record<View, Outline>>;
  // The pose she is in, and whether she faces the screen's left in profile.
  readonly pose: Pose;
  readonly facingLeft: boolean;
}

// What she is at, left alone (hands' idles.ts): how long she has been and how long she will be, in seconds; toward which side of
// the screen, 1 the right; and how far her hand is held out, 0 to 1.
export interface SpiritIdling {
  readonly doing: SpiritIdle;
  readonly seconds: number;
  readonly left: number;
  readonly side: 1 | -1;
  readonly held: number;
  // How high she looks, watching an animal: -1 down on the ground to 1 up in the air.
  readonly high?: number;
  // Where what she reaches for, or watches, is. The flat girl goes by its side alone.
  readonly at?: Place;
}

// A place in the forest: in meadow cells, and how high, as the land's own heights are.
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly high: number;
}

// Whether she is just noticing a tap (hands' play.ts), how far through, 0 to 1, and to which side of the screen it was; and whether she
// runs after a rabbit in play (hands' work.ts).
export interface SpiritAlso {
  readonly noticed?: { readonly through: number; readonly side: 1 | -1 };
  readonly chasing?: boolean;
}

export interface Outline {
  readonly corners: Readonly<Record<Piece, Float32Array>>;
  readonly from: Readonly<Record<Piece, number>>;
  readonly posed: Float32Array;
  // The order her corners are drawn in, the furthest piece first: as she faces us, and with her back to us.
  readonly facing: BufferAttribute;
  readonly behind: BufferAttribute;
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
}

// She stands on the land at the height `ground` gives at her (x, y) in meadow cells.
export function buildForestSpirit(kinds: ArtKinds, ramp: Texture, meadowSize: number, ground: (x: number, y: number) => number = () => 0): FlatSpirit {
  const outline = Object.fromEntries(SPIRIT_VIEWS.map((view) => [view, readOutline(view, kinds, ramp)])) as Record<View, Outline>;
  const puppet = new Scene();
  for (const view of SPIRIT_VIEWS) puppet.add(outline[view].mesh);

  const picture = new WebGLRenderTarget(PICTURE_PIXELS, PICTURE_PIXELS, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  const across = PICTURE.half * 2 * SPIRIT_SCALE;
  const material = shadowMaterial(picture.texture);
  // Her soles at its origin.
  const figure = new Mesh(new PlaneGeometry(across, across).translate(0, across / 2 + PICTURE.low * SPIRIT_SCALE, 0), material);
  figure.frustumCulled = false;
  figure.matrixAutoUpdate = false;
  // After the water and the other see-through things on the ground.
  figure.renderOrder = 2;
  let stale = true;
  const eye = new Camera();
  figure.onBeforeRender = (renderer) => {
    if (!stale) return;
    stale = false;
    drawPicture(renderer as WebGLRenderer, puppet, eye, picture);
  };

  const shadow = new Mesh(softSpot(0.27), new MeshBasicMaterial({ color: SPIRIT_COLOURS.shadow, vertexColors: true, transparent: true, depthWrite: false }));
  const group = new Group();
  group.add(shadow, figure);

  const half = meadowSize / 2;
  const square = squareToCamera();
  const [right, up] = [new Vector3().setFromMatrixColumn(square, 0), new Vector3().setFromMatrixColumn(square, 1)];

  const sized = new Vector3();
  const trail = createTrail();
  let pose = idlePose(0);
  let shown = pose;
  let last: { x: number; y: number; seconds: number; through: number; doing: string } | undefined;
  // How fast she goes, smoothed; her double steps so far; which way she faces; and what she is passing from, how long ago.
  let speed = 0;
  let cycle = 0;
  let facingLeft = false;
  let from: Pose | undefined;
  let since = 0;
  // How far round she has turned to where she faces, 0 to 1.
  let round = 1;

  function place(x: number, y: number, seconds: number, running: boolean, dance?: SpiritDance | SpiritMoment, through = 0, idling?: SpiritIdling, { noticed, chasing = false }: SpiritAlso = {}): void {
    const doing = running ? "going" : (dance ?? idling?.doing ?? "standing");
    // A dance stepped on while the clock is held (a picture check) moves her hair on with it.
    const danced = last !== undefined && doing === last.doing && dance !== undefined ? Math.max(0, through - last.through) * 2 : 0;
    const passed = last === undefined ? 0 : Math.min(LONGEST, Math.max(0, seconds - last.seconds) || danced);
    if (last !== undefined && passed > 0) {
      const [dx, dy] = [x - last.x, y - last.y];
      const now = running ? Math.hypot(dx, dy) / passed : 0;
      speed += (now - speed) * (running ? 1 - Math.exp(-passed / 0.05) : 1);
      const over = dx * right.x + dy * right.z;
      if (running && Math.abs(over) > 1e-4) {
        if (over < 0 !== facingLeft && shown.view === "side") turnTrail(trail.now);
        facingLeft = over < 0;
      }
    }
    // Idling, she is turned to the thing.
    round = running || doing !== "watches" ? 1 : Math.min(1, round + passed / TURNS);
    if (!running && dance === undefined && idling !== undefined && idling.side < 0 !== facingLeft) {
      if (doing === "watches" && last?.doing === "watches") round = 1 - round;
      if (shown.view === "side") turnTrail(trail.now);
      facingLeft = idling.side < 0;
    }
    const run = chasing ? CHASING_RUN : Math.min(1, Math.max(0, (speed - WALKS) / (RUNS - WALKS)));
    if (running) cycle += passed * Math.min(speed / (STRIDE.walk + (STRIDE.run - STRIDE.walk) * run), QUICKEST.walk + (QUICKEST.run - QUICKEST.walk) * run);
    else cycle = 0;

    if (last !== undefined && doing !== last.doing) {
      from = shown;
      since = 0;
    } else since += passed;
    const target = running ? (chasing ? chasingPose(cycle + 0.1, seconds) : goingPose(cycle + 0.1, run)) : dance !== undefined ? { ...DANCES, ...MOMENTS }[dance](through) : idling !== undefined ? IDLES[idling.doing](idling.seconds, idling.left, idling.held, idling.high) : idlePose(seconds);
    pose = from === undefined || since >= EASE ? target : between(from, target, since / EASE);
    if (noticed !== undefined) pose = noticing(pose, noticed.through, noticed.side, doing === "standing");

    // Seen from the front she swings the way she swung in profile, to the screen's left or right.
    if (pose.view !== shown.view && facingLeft) turnTrail(trail.now);
    if (passed > 0) {
      const same = pose.view === shown.view;
      const over = same ? (pose.x + 0.3 * pose.lean - shown.x - 0.3 * shown.lean) / passed : 0;
      const rose = same ? (pose.lift + pose.y - shown.lift - shown.y) / passed : 0;
      const spun = same ? (pose.spin - shown.spin) / passed : 0;
      trail.step(passed, over * 1.6 + (running ? speed * 0.55 : 0), rose, Math.abs(spun) > 40 ? 0 : spun, pose.lean + pose.head + pose.hair);
    }
    shown = pose;
    last = { x, y, seconds, through, doing };

    for (const view of SPIRIT_VIEWS) outline[view].mesh.visible = view === pose.view;
    poseOutline(outline[pose.view], pose, trail.now, pose.view === "side" && facingLeft, edgeOn(1 - 2 * smoothed(1 - round)));
    stale = true;

    const floor = ground(x, y);
    const [atX, atZ] = [x - half, y - half];
    figure.matrix.copy(square).scale(sized.setScalar(pose.size)).setPosition(atX, floor + pose.lift * SPIRIT_SCALE, atZ);
    figure.matrixWorldNeedsUpdate = true;
    material.uniforms.shown!.value = pose.shown;
    figure.visible = shadow.visible = pose.shown > 0;
    material.uniforms.glow!.value = pose.glow;
    material.uniforms.seconds!.value = seconds % 1000;
    // Her soft spot stays on the ground, smaller and fainter as she leaves it.
    shadow.position.set(atX, floor + 0.1, atZ);
    shadow.scale.setScalar((pose.size * pose.shown) / (1 + pose.lift * 1.6) || 1e-3);
  }

  // A point of her own plane, in the scene.
  const inScene = ([u, v]: Point, out: Vector3): Vector3 =>
    out.setFromMatrixPosition(figure.matrix).addScaledVector(right, (shown.view === "side" && facingLeft ? -u : u) * SPIRIT_SCALE).addScaledVector(up, v * SPIRIT_SCALE);

  place(half, half, 0, false);
  return {
    group,
    figure,
    shadow,
    outline,
    get pose() {
      return shown;
    },
    get facingLeft() {
      return facingLeft;
    },
    place,
    before(cells = FEET_NEARER) {
      material.uniforms.nearer!.value = cells;
    },
    hand: (out) => inScene(handAt(shown), out),
    hair: (out) => inScene(hairAt(shown), out),
  };
}

// How her picture is turned to lie square to the camera's sight: its columns the screen's right, up it, and toward us.
export function squareToCamera(): Matrix4 {
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  const up = new Vector3(0, 1, 0).applyAxisAngle(right, -LEAN_BACK);
  return new Matrix4().makeBasis(right, up, new Vector3().crossVectors(right, up));
}

const smoothed = (t: number): number => t * t * (3 - 2 * t);
// Never so narrow as she turns that she is not to be seen.
const edgeOn = (round: number): number => (round < 0 ? Math.min(-0.25, round) : Math.max(0.25, round));

function turnTrail(trailing: { hairL: number; hairR: number; skirt: number }): void {
  [trailing.hairL, trailing.hairR, trailing.skirt] = [-trailing.hairR, -trailing.hairL, -trailing.skirt];
}

function poseOutline(outline: Outline, pose: Pose, trailing: Parameters<typeof posePiece>[4], left: boolean, round = 1): void {
  const placed = placePieces(pose);
  for (const piece of PIECES) posePiece(piece, outline.corners[piece], pose, placed[piece], trailing, outline.posed, outline.from[piece] * 2);
  if (left) for (let i = 0; i < outline.posed.length; i += 2) outline.posed[i] = -outline.posed[i]!;
  if (round !== 1) for (let i = 0; i < outline.posed.length; i += 2) outline.posed[i] = outline.posed[i]! * round;
  // Spun round, her hair is over her back.
  outline.mesh.geometry.setIndex(Math.cos(pose.spin) < 0 ? outline.behind : outline.facing);
  outline.mesh.geometry.getAttribute("position").needsUpdate = true;
}

// Her one hue in a few flat steps, like layers of thin paper: from her dark hair toward the halo's violet.
function shadeOf(piece: Piece, view: View): number {
  switch (piece) {
    case "head": return SHADES.head;
    case "hairl": case "hairr": return SHADES.hair;
    case "body": case "skirt": return SHADES.dress;
    default: return view === "side" && piece.endsWith("r") ? SHADES.dress : SHADES.limbs;
  }
}

// A view's pieces from the art seam: each one's face toward us, flattened to (u, v, sway) corners in her own plane.
function readOutline(view: View, kinds: ArtKinds, ramp: Texture): Outline {
  const drawn = kinds.has(SPIRIT_KIND, view) ? kinds.draw(SPIRIT_KIND, view, 1, () => new BufferGeometry(), ramp) : undefined;
  const parts = (drawn?.userData.parts ?? {}) as Record<string, Mesh>;
  const corners = {} as Record<Piece, Float32Array>;
  const from = {} as Record<Piece, number>;
  let total = 0;
  for (const piece of PIECES) {
    const geometry = piece === "body" ? drawn?.geometry : parts[view === "side" ? `${piece}side` : piece]?.geometry;
    corners[piece] = geometry === undefined ? standIn(piece, view) : toward(geometry, view);
    from[piece] = total;
    total += corners[piece].length / 3;
  }
  const posed = new Float32Array(total * 2);
  const light = new Float32Array(total * 2);
  for (const piece of PIECES) for (let k = from[piece]; k < from[piece] + corners[piece].length / 3; k += 1) light.set([0, Math.sqrt(shadeOf(piece, view))], k * 2);
  const order = (layers: readonly Piece[]): BufferAttribute =>
    new BufferAttribute(new Uint16Array(layers.flatMap((piece) => Array.from({ length: corners[piece].length / 3 }, (_, k) => from[piece] + k))), 1);
  const [facing, behind] = [order(LAYERS[view]), order(LAYERS[view === "stand" ? "back" : view])];
  const geometry = new BufferGeometry();
  geometry.setIndex(facing);
  geometry.setAttribute("position", new BufferAttribute(posed, 2));
  geometry.setAttribute("light", new BufferAttribute(light, 2));
  // Round her whole picture: three would measure her corners to sort her, and with no third number to read it finds NaN.
  geometry.boundingSphere = new Sphere(new Vector3(0, PICTURE.low + PICTURE.half, 0), PICTURE.half * Math.SQRT2);
  const mesh = new Mesh(geometry, outlineMaterial());
  mesh.frustumCulled = false;
  mesh.userData.fromAsset = drawn !== undefined;
  return { corners, from, posed, facing, behind, mesh };
}

// The corners of the faces toward the viewer: standing she faces +X, her left hand toward -Z; in profile +Z is to us.
function toward(geometry: BufferGeometry, view: View): Float32Array {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const sway = geometry.getAttribute("sway");
  const out: number[] = [];
  for (let i = 0; i < position.count; i += 1) {
    if ((view === "stand" ? normal.getX(i) : normal.getZ(i)) < 0.5) continue;
    out.push(view === "stand" ? -position.getZ(i) : position.getX(i), position.getY(i), sway.getX(i));
  }
  return new Float32Array(out);
}

// Her pieces while there is no accepted asset: plain strokes from joint to joint, a round head and a bell of a skirt.
function standIn(piece: Piece, view: View): Float32Array {
  const joints = JOINTS[view];
  const way = piece.endsWith("r") && view === "stand" ? -1 : 1;
  const side = ([u, v]: Point): Point => [u * way, v];
  const oval = (u: number, v: number, ru: number, rv: number): Point[] => Array.from({ length: 16 }, (_, k): Point => [u + ru * Math.cos((k * Math.PI) / 8), v + rv * Math.sin((k * Math.PI) / 8)]);
  const stroke = (a: Point, b: Point, r: number): Point[] => {
    const along = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return ([[b, along - Math.PI / 2], [a, along + Math.PI / 2]] as const).flatMap(([p, start]) => Array.from({ length: 5 }, (_, k): Point => [p[0] + r * Math.cos(start + (k * Math.PI) / 4), p[1] + r * Math.sin(start + (k * Math.PI) / 4)]));
  };
  const outlineOf = (): Point[] => {
    switch (piece) {
      case "head": return oval(joints.neck[0], 0.573, 0.13, 0.126);
      case "body": return stroke(joints.neck, joints.pelvis, 0.04);
      case "skirt": return [[joints.pelvis[0] - 0.04, 0.38], [joints.pelvis[0] - 0.14, 0.15], [joints.pelvis[0] + 0.14, 0.15], [joints.pelvis[0] + 0.04, 0.38]];
      case "hairl": case "hairr": return stroke([joints.hair[0] + 0.05 * (piece === "hairl" ? 1 : -1), 0.55], [joints.hair[0] + 0.06 * (piece === "hairl" ? 1 : -1), 0.32], 0.05);
      case "upperarml": case "upperarmr": return stroke(side(joints.shoulder), side(joints.elbow), 0.016);
      case "forearml": case "forearmr": return stroke(side(joints.elbow), side(joints.wrist), 0.013);
      case "thighl": case "thighr": return stroke(side(joints.hip), side(joints.knee), 0.018);
      case "shinl": case "shinr": return stroke(side(joints.knee), side(joints.ankle), 0.014);
      case "footl": case "footr": return stroke(side(joints.ankle), side([joints.ankle[0] + 0.025, 0.015]), 0.014);
    }
  };
  const points = outlineOf();
  const out: number[] = [];
  for (let k = 1; k + 1 < points.length; k += 1) for (const p of [points[0]!, points[k]!, points[k + 1]!]) out.push(p[0], p[1], 0);
  return new Float32Array(out);
}

// Her outline's picture: red where she is, green unused now that nothing on her face lights, blue her step of shade.
function outlineMaterial(): ShaderMaterial {
  const middle = PICTURE.low + PICTURE.half;
  return new ShaderMaterial({
    side: DoubleSide,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    vertexShader: `attribute vec2 light;
varying vec2 lit;
void main() {
  lit = light;
  gl_Position = vec4( position.x / ${PICTURE.half.toFixed(3)}, ( position.y - ${middle.toFixed(3)} ) / ${PICTURE.half.toFixed(3)}, 0.0, 1.0 );
}`,
    fragmentShader: `varying vec2 lit;
void main() { gl_FragColor = vec4( 1.0, lit, 1.0 ); }`,
  });
}

const cleared = new Vector4();
const kept = new Color();
function drawPicture(renderer: WebGLRenderer, puppet: Scene, eye: Camera, picture: WebGLRenderTarget): void {
  const target = renderer.getRenderTarget();
  const shadows = renderer.shadowMap.autoUpdate;
  renderer.getClearColor(kept);
  cleared.w = renderer.getClearAlpha();
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(picture);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(puppet, eye);
  renderer.setClearColor(kept, cleared.w);
  renderer.shadowMap.autoUpdate = shadows;
  renderer.setRenderTarget(target);
}

// Lying back, her head is over the ground behind her, where a flower there would poke through: drawn at the depth of
// her feet (a little nearer the camera, clear of the ground), she sorts like a drawing standing where her feet are.
export const AT_HER_FEET = `uniform float nearer;
varying vec2 at;
void main() {
  at = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  vec4 feet = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
  feet.z += nearer;
  feet = projectionMatrix * feet;
  gl_Position.z = feet.z / feet.w * gl_Position.w;
}`;

// Herself, from her outline's picture: soft-edged, each layer one flat shade, all of them a little deeper at her crown and thinning at her feet,
// lit by nothing; outside her edge the halo, brightest where it touches her.
function shadowMaterial(picture: Texture): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      picture: { value: picture },
      shade: { value: new Color(SPIRIT_COLOURS.shadow) },
      halo: { value: new Color(SPIRIT_COLOURS.halo) },
      light: { value: new Color(SPIRIT_COLOURS.light) },
      glow: { value: 0 },
      seconds: { value: 0 },
      shown: { value: 1 },
      nearer: { value: FEET_NEARER },
    },
    vertexShader: AT_HER_FEET,
    fragmentShader: `uniform sampler2D picture;
uniform vec3 shade;
uniform vec3 halo;
uniform vec3 light;
uniform float glow;
uniform float seconds;
uniform float shown;
varying vec2 at;
float ring( float away, float blur ) {
  float sum = 0.0;
  for ( int k = 0; k < 8; k ++ ) {
    float turn = 0.7853982 * float( k ) + away * 9.0;
    sum += textureLod( picture, at + away * vec2( cos( turn ), sin( turn ) ), blur ).r;
  }
  return sum / 8.0;
}
void main() {
  // A little sharper than her size asks, so the taper of her jaw and the tilt of her head stay clear at game size.
  vec4 her = texture2D( picture, at, -0.7 );
  float near = ring( 0.022, 2.0 );
  float wide = ring( 0.055, 3.2 );
  float moon = 0.42 * smoothstep( 0.0, 0.7, near ) + wide * ( 0.4 + 0.75 * glow + 0.05 * sin( seconds * 1.8 ) );
  float step = her.b / max( her.r, 0.01 );
  vec3 body = mix( shade * 0.5, halo, step * step ) * mix( 1.1, 0.95, smoothstep( 0.1, 0.8, at.y ) );
  float solid = mix( 0.86, 0.98, smoothstep( 0.08, 0.35, at.y ) );
  vec3 colour = mix( mix( halo, light, 0.22 + 0.3 * glow ), body, her.r );
  colour = mix( colour, light, her.g );
  float alpha = mix( min( moon, 0.85 ), solid, her.r );
  gl_FragColor = vec4( colour, alpha * shown );
  #include <colorspace_fragment>
}`,
  });
}

// A round spot on the ground, dark in its middle and fading to nothing at its rim.
export function softSpot(radius: number): BufferGeometry {
  const geometry = new CircleGeometry(radius, 20).rotateX(-Math.PI / 2);
  const colour = new Float32Array(geometry.getAttribute("position").count * 4).fill(1);
  for (let i = 0; i < colour.length / 4; i += 1) colour[i * 4 + 3] = i === 0 ? 0.62 : 0;
  geometry.setAttribute("color", new BufferAttribute(colour, 4));
  return geometry;
}
