// The stage renderer: draws an asset through the game's own seam (src/art-kinds.ts) on the game's real meadow stage,
// its painted ground lush, under its fixed camera, lights and shadows. pnpm art render|lineup screenshot it; any Vite server rooted at
// packages/look-and-sound shows it live at /art/render/index.html?view=<view>&id=<id>&tool=<blender|sculta>.
//
//   view=close        one, close up (2.2 cells across the screen)
//   view=game         a few, at game scale (the game's 22 cells across)
//   view=silhouette   one, close up, flat black on white: does the shape read without its colours?
//   view=herd         many as one InstancedMesh at game scale, animals hopping by their instance transforms: a plant
//                     at meadow density (a tuft per cell, as the meadow plants them, 400), an animal scattered (40);
//                     &spread=meadow|scatter and &count=<n> ask for another
//   view=hop          one animal at five moments of a hop, close up, its sway at full swing: how it animates; a plant,
//                     which does not hop, at its sway's full swing one way, at rest and full swing the other way
//   view=beside-close both tools' versions side by side, close up (Blender's on the left, Sculta's on the right)
//   view=beside-game  both tools' versions, a few of each, at game scale (Blender's on the left)
//   view=states-close every growth state of one asset in a row at true relative size, close up, each tool's version
//                     its own row (Blender's above, Sculta's below)
//   view=states-game  the same rows at game scale
//   view=growth       every growth state of one version in a row at true relative scale, then the rabbit (its drawn
//                     version) for scale, on the meadow
//   view=lineup       every accepted asset (and this one) in each of its states, and a painted piece of each kind of the
//                     game's scenery, each as big as the game draws it: animals and plants in front, trees and scenery
//                     behind
//   view=lineup-close the animals and plants of the line-up, nearer, the low scenery beside them
//   view=scene        an in-game scene at game scale: a fresh forest's scenery and emblem tree, and in its glade trees
//                     and the research pass's counts of animals and plants (shots.ts's SCENE_COUNTS), all in their
//                     drawn versions, as big as the game draws them
//   view=frame        modular scenery (an asset.json with a layout): a meadow framed by its pieces, the opening at the
//                     back, two rabbits by it, at game scale, the way the eye meets the edge
//   view=run          modular scenery: one straight run, run, run, opening, run, run, closer, to look for seams
//
// A state asset.json says is flat ("faces", the spirit's) stands square to the camera in every view, herds included.
// &tool picks the version (each asset's drawn one if none is named; the line-up always shows drawn versions).
// &state=<state> draws that state in the one-state views (the size state if none is named).
// &t=<seconds> freezes the clock for a screenshot; without it the herd moves.
import { glade, MEADOW_SIZE } from "@little-forest/meadow/meadow";
import { Box3, BufferAttribute, Color, Euler, Matrix4, Mesh, MeshBasicMaterial, type Object3D, PCFShadowMap, Quaternion, Vector3, WebGLRenderer } from "three";

import { allArtKinds, type ArtKinds, type ArtRecord, type ArtTool } from "../../src/art-kinds.ts";
import { FLY_HEIGHT } from "../../src/bees.ts";
import { buildEmblemTree } from "../../src/emblem-tree.ts";
import { buildFlatPieces, type FlatPlacement, gameFlatSources } from "../../src/flattened.ts";
import { buildForestSpirit, SPIRIT_KIND, SPIRIT_SCALE } from "../../src/forest-spirit.ts";
import { drawnScale, tuftBreadth, tuftHeight, TUFT_LEAST } from "../../src/meadow-plants.ts";
import { AZIMUTH_DEGREES, buildMeadowStage, CELLS_ACROSS, ELEVATION_DEGREES, GROUND_CELLS, groundPictures } from "../../src/meadow-stage.ts";
import { KIND_SCALE, PIECES, type SceneryKind, sceneryPieces } from "../../src/scenery.ts";
import { facingTurn, framePieces, growthRow, herdOf, LINEUP_SCENERY, meadowSpread, rowAlong, runPieces, SCENE_COUNTS, seeded, type Faces, type Layout, type Piece, type Spread } from "./shots.ts";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "herd";
const id = params.get("id");
const tool = (params.get("tool") ?? undefined) as ArtTool | undefined;
const frozen = params.has("t") ? Number(params.get("t")) : undefined;

// The game's own ground, painted and lush, under its own sun.
const stage = buildMeadowStage(await groundPictures());
stage.paintGrass(new Float32Array(GROUND_CELLS * GROUND_CELLS).fill(1));
// What the stage stands things in, and what lights itself: left as it is when everything live is given its shadows.
const setting = new Set<Object3D>(stage.scene.children);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
stage.resize(innerWidth, innerHeight);
const ramp = stage.ramp;

const { kinds, records } = await allArtKinds(view.startsWith("lineup") || view === "scene" ? undefined : tool);
const byTool: Record<ArtTool, ArtKinds> | undefined = view.startsWith("beside-") || view.startsWith("states-")
  ? { blender: (await allArtKinds("blender")).kinds, sculta: (await allArtKinds("sculta")).kinds }
  : undefined;
const subject = records.find((record) => record.id === id);
if (id !== null && subject === undefined) throw new Error(`no asset ${id}`);
const sizeState = (record: ArtRecord) => record.size.state ?? record.states[0]!;
const asked = params.get("state");
if (asked !== null && subject !== undefined && !subject.states.includes(asked)) throw new Error(`${id} has no state ${asked}`);
const shown = (record: ArtRecord) => (asked !== null && record === subject ? asked : sizeState(record));
const missing = () => {
  throw new Error("no placeholder in the art renderer: every asset drawn here has a GLB");
};

stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const towardViewer = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
// A flat state stands square to the camera in every view; anything else at the turn the view gives it.
const turnOf = (record: ArtRecord & { faces?: Faces }, state: string, turn: number) => facingTurn(record, state, AZIMUTH_DEGREES, turn);
const at = (record: ArtRecord, position: Vector3, turn: number, from: ArtKinds = kinds, state = shown(record)) => {
  const herd = from.draw(record.kind, state, 1, missing, ramp);
  herd.setMatrixAt(0, new Matrix4().compose(position, new Quaternion().setFromEuler(new Euler(0, turnOf(record, state, turn), 0)), new Vector3(1, 1, 1)));
  stage.scene.add(herd);
  return herd;
};
// A state's size as drawn, its moving parts with it (the spirit's hair hangs wider than her body).
const boxOf = (from: ArtKinds, kind: string, state: string) => new Box3().setFromObject(from.draw(kind, state, 1, missing, ramp));
// How much bigger than its asset the game draws a thing full grown: the short grass on lush ground broader and taller each
// by its own measure (src/meadow-plants.ts), anything else the same every way.
const gameScale = (kind: string, state: string): Vector3 =>
  kind === "grass-tuft" ? new Vector3(tuftBreadth(1), tuftHeight(1) / boxOf(kinds, kind, state).max.y, tuftBreadth(1)) : new Vector3().setScalar(drawnScale(kind, state));
// A three-quarter turn, so the asset's +X front shows to the camera.
const QUARTER = 0.5;

function zoomTo(cellsAcross: number, middle?: Vector3): void {
  stage.camera.zoom = CELLS_ACROSS / cellsAcross;
  stage.camera.updateProjectionMatrix();
  if (middle) {
    stage.camera.position.add(middle);
    stage.camera.lookAt(middle);
  }
}

let animate: (seconds: number) => void = () => {};

// What stands in the line-up, as the game draws it: how wide and tall it is, in cells, and how to stand it somewhere.
interface Thing {
  readonly wide: number;
  readonly tall: number;
  stand(at: Vector3): void;
}

function assetThing(record: ArtRecord, state: string): Thing {
  const scale = gameScale(record.kind, state);
  const box = boxOf(kinds, record.kind, state);
  return {
    wide: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * scale.x,
    tall: box.max.y * scale.y,
    stand(position) {
      const herd = kinds.draw(record.kind, state, 1, missing, ramp);
      herd.setMatrixAt(0, new Matrix4().compose(position, new Quaternion().setFromEuler(new Euler(0, turnOf(record, state, QUARTER), 0)), scale));
      stage.scene.add(herd);
    },
  };
}

// The spirit as the game draws her (src/forest-spirit.ts), from her asset's pieces: standing, facing us, or on her way.
function spiritThing(state: string): Thing {
  const box = boxOf(kinds, SPIRIT_KIND, state);
  return {
    wide: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * SPIRIT_SCALE,
    tall: box.max.y * SPIRIT_SCALE,
    stand(position) {
      const spirit = buildForestSpirit(kinds, ramp, 0);
      // On her way she has come the last cell at a walk.
      const steps = state === "side" ? 20 : 0;
      for (let step = steps; step >= 0; step -= 1) {
        const from = position.clone().addScaledVector(right, -step * 0.05);
        spirit.place(from.x, from.z, (steps - step) * 0.03, state === "side");
      }
      setting.add(spirit.group);
      stage.scene.add(spirit.group);
    },
  };
}

// The game's painted scenery (src/scenery.ts): what is to stand, put on the stage together by standPainted.
const painting: FlatPlacement[] = [];
const flat = view === "scene" || view.startsWith("lineup") ? await gameFlatSources() : undefined;
function paintedThing(kind: SceneryKind): Thing {
  const { id, pixels, ground } = flat!.record.pieces.find((piece) => piece.id === PIECES[kind][0])!;
  const [scale, cell] = [KIND_SCALE[kind], flat!.record.pixelsPerCell];
  return {
    wide: (pixels[0] / cell) * scale,
    tall: ((ground[1] / cell) * scale) / Math.cos((ELEVATION_DEGREES * Math.PI) / 180),
    stand(position) {
      const at = position.clone().addScaledVector(right, ((ground[0] - pixels[0] / 2) / cell) * scale);
      painting.push({ id, x: at.x, z: at.z, scale });
    },
  };
}
function standPainted(): void {
  const { group } = buildFlatPieces(painting, flat!);
  setting.add(group);
  stage.scene.add(group);
}

if (view === "close" || view === "silhouette") {
  const herd = at(subject!, new Vector3(), QUARTER);
  zoomTo(Math.max(2.2, subject!.size.cells * 2.9), new Vector3(0, subject!.size.along === "height" ? subject!.size.cells / 2 : subject!.size.cells * 0.45, 0));
  if (view === "silhouette") {
    stage.scene.background = new Color("#ffffff");
    // Neither the ground nor the water under it; and the moving parts, which ride on the body, as black as it is.
    for (const thing of stage.scene.children) if (thing instanceof Mesh && thing !== herd) thing.visible = false;
    const black = new MeshBasicMaterial({ color: "#000000" });
    herd.traverse((thing) => {
      if (thing instanceof Mesh) thing.material = black;
    });
  }
} else if (view === "game") {
  for (const [x, z, turn] of [[0, 0, 0.3], [-2.2, 1.4, 2.2], [2.1, -1.2, -0.8], [1.2, 2.3, 1.2]] as const) at(subject!, new Vector3(x, 0, z), turn);
} else if (view === "beside-close") {
  const apart = subject!.size.cells * 0.75;
  at(subject!, right.clone().multiplyScalar(-apart), QUARTER, byTool!.blender);
  at(subject!, right.clone().multiplyScalar(apart), QUARTER, byTool!.sculta);
  zoomTo(Math.max(2.6, subject!.size.cells * 4.2), new Vector3(0, subject!.size.along === "height" ? subject!.size.cells / 2 : subject!.size.cells * 0.45, 0));
} else if (view === "beside-game") {
  for (const [side, from] of [[-1, byTool!.blender], [1, byTool!.sculta]] as const) {
    for (const [x, z, turn] of [[1.6, 0, 0.3], [2.6, 1.4, 2.2], [3.4, -1.2, -0.8], [2.4, 2.3, 1.2]] as const) {
      at(subject!, right.clone().multiplyScalar(x * side).addScaledVector(towardViewer, z), turn, from);
    }
  }
} else if (view === "states-close" || view === "states-game") {
  // Each state in asset.json's order, left to right, in columns as wide as the state's wider version; Blender's row
  // stands far enough behind Sculta's that it shows whole above it.
  const states = subject!.states;
  const boxes = (["blender", "sculta"] as const).map((tool) =>
    states.map((state) => boxOf(byTool![tool], subject!.kind, state)),
  );
  const footprint = (box: Box3) => Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const widths = states.map((_, i) => Math.max(...boxes.map((row) => footprint(row[i]!))));
  const tallest = Math.max(...boxes.flat().map((box) => box.max.y));
  const deepest = Math.max(...widths);
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  const behind = tallest / Math.tan(elevation) + deepest + Math.max(0.1, tallest * 0.3);
  const { centres, total } = rowAlong(widths, Math.max(0.15, deepest * 0.6));
  for (const [depth, from] of [[-behind / 2, byTool!.blender], [behind / 2, byTool!.sculta]] as const) {
    states.forEach((state, i) => {
      const herd = from.draw(subject!.kind, state, 1, missing, ramp);
      herd.setMatrixAt(0, new Matrix4().compose(
        right.clone().multiplyScalar(centres[i]!).addScaledVector(towardViewer, depth),
        new Quaternion().setFromEuler(new Euler(0, turnOf(subject!, state, QUARTER), 0)),
        new Vector3(1, 1, 1),
      ));
      stage.scene.add(herd);
    });
  }
  if (view === "states-close") {
    const high = behind * Math.sin(elevation) + tallest * Math.cos(elevation) + deepest * Math.sin(elevation);
    zoomTo(Math.max(2.2, total * 1.2, high * (innerWidth / innerHeight) * 1.25), new Vector3(0, tallest / 2, 0));
  }
  animate = () => {
    byTool!.blender.tick(Math.PI / 2 / 1.8);
    byTool!.sculta.tick(Math.PI / 2 / 1.8);
  };
} else if (view === "hop" && subject!.category !== "animal") {
  // A plant does not hop: full swing one way, at rest, full swing the other way, left to right. Each is its own mesh
  // with its one instance at the mesh's origin, so all three sway in the same phase, and the sway weights are turned
  // round (or stilled) instead.
  const geometry = kinds.geometry(subject!.kind, shown(subject!), missing);
  const weights = geometry.getAttribute("sway").array as Float32Array;
  const apart = Math.max(0.5, subject!.size.cells * 1.2);
  [-1, 0, 1].forEach((swing, i) => {
    const herd = at(subject!, new Vector3(), QUARTER);
    herd.geometry = geometry.clone();
    herd.geometry.setAttribute("sway", new BufferAttribute(weights.map((weight) => weight * swing), 1));
    herd.position.copy(right).multiplyScalar((i - 1) * apart);
  });
  zoomTo(Math.max(2.2, subject!.size.cells * 4.5), new Vector3(0, subject!.size.along === "height" ? subject!.size.cells / 2 : subject!.size.cells * 0.45, 0));
  animate = () => kinds.tick(Math.PI / 2 / 1.8);
} else if (view === "hop") {
  // Rest, lifting off, the top of the hop (stretched), landing (squashed), and rest again, left to right; the ears at
  // full sway.
  const moments = [1.5, 0.06, 0.27, 0.65, 0.9];
  const apart = subject!.size.cells * 1.25;
  moments.forEach((cycle, i) => {
    const herd = at(subject!, new Vector3(), QUARTER);
    const pose = hop(cycle);
    herd.setMatrixAt(0, new Matrix4().compose(
      right.clone().multiplyScalar((i - (moments.length - 1) / 2) * apart).setY(pose.height),
      new Quaternion().setFromEuler(new Euler(0, turnOf(subject!, shown(subject!), QUARTER), 0)),
      pose.scale,
    ));
  });
  zoomTo(subject!.size.cells * 7.5, new Vector3(0, subject!.size.cells * 0.5, 0));
  animate = () => kinds.tick(Math.PI / 2 / 1.8);
} else if (view === "lineup" || view === "lineup-close") {
  // Every accepted asset (and this one, if not yet accepted) in each of its states, with a painted piece of each kind of
  // the game's scenery, each as big as the game draws it: the animals and plants in the front row, the trees and scenery
  // in a row behind, standing far enough back that they show whole above it. lineup-close is the front row, nearer, the
  // low scenery beside it.
  const accepted = records.filter((record) => record.status === "accepted" && record.id !== id);
  if (subject) accepted.push(subject);
  const order = ["animal", "plant", "tree", "scenery"];
  accepted.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  const small = (record: ArtRecord) => record.category === "animal" || record.category === "plant";
  const assets = (some: ArtRecord[]) => some.flatMap((record) => record.states.map((state) => (record.kind === SPIRIT_KIND ? spiritThing(state) : assetThing(record, state))));
  const painted = LINEUP_SCENERY[view].map(paintedThing);
  const rows: Thing[][] = view === "lineup-close"
    ? [[...assets(accepted.filter(small)), ...painted]]
    : [[...assets(accepted.filter((record) => !small(record))), ...painted], assets(accepted.filter(small))];
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  const front = rows[rows.length - 1]!;
  const frontTallest = Math.max(...front.map((thing) => thing.tall));
  const behind = rows.length > 1 ? frontTallest / Math.tan(elevation) + Math.max(...rows.flat().map((thing) => thing.wide)) * 0.6 + 0.3 : 0;
  let widest = 0;
  rows.forEach((row, r) => {
    const { centres, total } = rowAlong(row.map((thing) => thing.wide), view === "lineup-close" ? 0.2 : 0.3);
    widest = Math.max(widest, total);
    const depth = (r - (rows.length - 1) / 2) * behind;
    row.forEach((thing, i) => thing.stand(right.clone().multiplyScalar(centres[i]!).addScaledVector(towardViewer, depth)));
  });
  standPainted();
  const tallest = Math.max(...rows.flat().map((thing) => thing.tall));
  const high = behind * Math.sin(elevation) + tallest * Math.cos(elevation);
  zoomTo(Math.max(3, widest * 1.12, high * (innerWidth / innerHeight) * 1.3), new Vector3(0, tallest * 0.35, 0));
} else if (view === "scene") {
  // An in-game scene at the game's own scale: the scenery and the emblem tree where a fresh forest has them, and in its
  // glade a few trees and the research pass's counts of plants and animals (SCENE_COUNTS), each as big as the game draws
  // it, frozen mid-hop.
  const random = seeded(11);
  const place = (kind: string, state: string, matrices: Matrix4[]) => {
    const herd = kinds.draw(kind, state, matrices.length, missing, ramp);
    const scale = gameScale(kind, state);
    matrices.forEach((matrix, i) => herd.setMatrixAt(i, matrix.scale(scale)));
    stage.scene.add(herd);
  };
  const turned = (x: number, y: number, z: number, turn: number, scale = new Vector3(1, 1, 1)) =>
    new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), scale);
  const half = MEADOW_SIZE / 2;
  for (const { id, x, y, scale } of sceneryPieces(MEADOW_SIZE)) painting.push({ id, x: x - half, z: y - half, scale });
  standPainted();
  stage.scene.add(buildEmblemTree(MEADOW_SIZE, kinds, ramp).group);
  const trees: [state: string, x: number, z: number][] = [["grown", -3.0, 3.4], ["grown", 2.2, -3.3], ["young", -0.6, -3.2], ["grown", 4.6, 3.6], ["sapling", 0.8, 1.2], ["young", -3.2, 4.6]];
  const treeAt = trees.map(([, x, z]) => new Vector3(x, 0, z));
  trees.forEach(([state], i) => place("tree", state, [turned(treeAt[i]!.x, 0, treeAt[i]!.z, random() * 6)]));
  // A spot in the glade, clear of the trees' trunks.
  const { min, max } = glade(MEADOW_SIZE);
  const spot = (near?: Vector3, spread = 0): Vector3 => {
    for (;;) {
      const p = near ? near.clone().add(new Vector3((random() - 0.5) * spread, 0, (random() - 0.5) * spread)) : new Vector3(min + random() * (max - min) - half, 0, min + random() * (max - min) - half);
      const inside = [p.x, p.z].every((at) => at > min - half && at < max - half);
      if (inside && treeAt.every((tree) => tree.distanceTo(p) > 0.75)) return p;
    }
  };
  const patches = Array.from({ length: 7 }, () => spot());
  for (const { kind, state, count } of SCENE_COUNTS) {
    if (kind === SPIRIT_KIND || kind === "rabbit" || kind === "bee") continue;
    place(kind, state, Array.from({ length: count }, () => {
      const p = kind === "flower" ? spot(patches[Math.floor(random() * patches.length)], 2.6) : spot();
      // Each tuft has its own share of its size, as in the game.
      const own = kind === "grass-tuft" ? TUFT_LEAST + (1 - TUFT_LEAST) * random() : 1;
      return turned(p.x, 0, p.z, random() * 6.3, new Vector3().setScalar(own));
    }));
  }
  const count = (kind: string) => SCENE_COUNTS.find((thing) => thing.kind === kind)!.count;
  place("rabbit", "default", Array.from({ length: count("rabbit") }, () => {
    const p = spot();
    const pose = hop(random() * 2);
    return turned(p.x, pose.height, p.z, random() * 6.3, pose.scale);
  }));
  place("bee", "default", Array.from({ length: count("bee") }, () => {
    const p = spot(patches[Math.floor(random() * patches.length)], 2.2);
    return turned(p.x, FLY_HEIGHT + (random() - 0.5) * 0.1, p.z, random() * 6.3);
  }));
  spiritThing("stand").stand(new Vector3(1.4, 0, 1.8));
  animate = () => kinds.tick(Math.PI / 2 / 1.8);
} else if (view === "frame" || view === "run") {
  const layout = (subject as ArtRecord & { layout?: Layout }).layout;
  if (layout === undefined) throw new Error(`${id} declares no layout in its asset.json`);
  let pieces: Piece[];
  let shift = new Vector3();
  if (view === "frame") {
    pieces = framePieces(layout);
    // The frame sits a little towards the viewer, so its far corner shows at the top of the screen.
    shift = new Vector3(0.7, 0, 0.7);
    const rabbitTool = records.find((record) => record.kind === "rabbit")?.drawn;
    if (rabbitTool !== undefined) {
      // Two rabbits coming in through the opening, for scale.
      const rabbits = (await allArtKinds(rabbitTool)).kinds;
      const inside = Math.min(...pieces.map((piece) => piece.x)) + 0.9;
      const herd = rabbits.draw("rabbit", "default", 2, missing, ramp);
      [[inside, 0.2, 0.2], [inside + 1.1, -0.7, -0.4]].forEach(([x, z, turn], i) => {
        herd.setMatrixAt(i, new Matrix4().compose(new Vector3(x, 0, z).add(shift), new Quaternion().setFromEuler(new Euler(0, turn!, 0)), new Vector3(1, 1, 1)));
      });
      stage.scene.add(herd);
    }
  } else {
    const run = runPieces(layout);
    pieces = run.pieces;
    zoomTo(run.total * 0.82);
  }
  // One InstancedMesh per state, as the game draws them.
  for (const state of new Set(pieces.map((piece) => piece.state))) {
    const mine = pieces.filter((piece) => piece.state === state);
    const mesh = kinds.draw(subject!.kind, state, mine.length, missing, ramp);
    mine.forEach(({ x, z, turn }, i) => mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(x, 0, z).add(shift), new Quaternion().setFromEuler(new Euler(0, turn, 0)), new Vector3(1, 1, 1))));
    stage.scene.add(mesh);
  }
  animate = (seconds) => kinds.tick(seconds);
} else if (view === "growth") {
  // Each state as made (the GLB holds them at their true sizes), smallest first in the asset's order, then the
  // reference rabbit in its drawn version. Spaced by each one's measured footprint, since only one state is sized.
  const drawn = (await allArtKinds()).kinds;
  const rabbit = records.find((record) => record.id === "rabbit");
  const row = growthRow(subject!, rabbit).map((thing) => ({ ...thing, from: thing.record === subject ? kinds : drawn }));
  const boxes = row.map(({ record, state, from }) => boxOf(from, record.kind, state));
  const { centres, total } = rowAlong(boxes.map((box) => Math.max(0.3, box.max.x - box.min.x, box.max.z - box.min.z)), 0.35);
  row.forEach(({ record, state, from }, i) => at(record, right.clone().multiplyScalar(centres[i]!), QUARTER, from, state));
  const tallest = Math.max(...boxes.map((box) => box.max.y));
  zoomTo(Math.max(3, total * 1.6, tallest * 3), new Vector3(0, tallest * 0.4, 0));
} else if (view === "herd") {
  const { spread, count } = herdOf(subject!, {
    spread: (params.get("spread") ?? undefined) as Spread | undefined,
    count: params.has("count") ? Number(params.get("count")) : undefined,
  });
  const herd = kinds.draw(subject!.kind, shown(subject!), count, missing, ramp);
  stage.scene.add(herd);
  const random = seeded(7);
  // Scattered over the screen's shape rather than a square (x along the screen, z towards the viewer), or one in every
  // cell of the meadow's own grid.
  const things = spread === "meadow"
    ? meadowSpread(count).map(({ x, z, turn }) => ({ at: new Vector3(x, 0, z), heading: turn, phase: random() * 10 }))
    : Array.from({ length: count }, () => ({
        at: right.clone().multiplyScalar((random() - 0.5) * 11).addScaledVector(towardViewer, (random() - 0.5) * 7),
        heading: random() * Math.PI * 2,
        phase: random() * 10,
      }));
  const hops = subject!.category === "animal";
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const position = new Vector3();
  animate = (seconds) => {
    things.forEach((thing, i) => {
      const cycle = (seconds * 1.4 + thing.phase) % 2;
      const pose = hops ? hop(cycle) : { height: 0, scale: new Vector3(1, 1, 1), air: -1 };
      const travelled = hops ? (Math.floor((seconds * 1.4 + thing.phase) / 2) + Math.min(1, Math.max(0, pose.air))) * 0.3 : 0;
      const heading = thing.heading + Math.sin(travelled * 0.7) * 0.6;
      position.copy(thing.at);
      position.x += Math.cos(heading) * (travelled % 3);
      position.z -= Math.sin(heading) * (travelled % 3);
      position.y = pose.height;
      turn.setFromEuler(new Euler(0, turnOf(subject!, shown(subject!), heading), 0));
      herd.setMatrixAt(i, matrix.compose(position, turn, pose.scale));
    });
    herd.instanceMatrix.needsUpdate = true;
    kinds.tick(seconds);
  };
} else {
  throw new Error(`no view ${view}`);
}

// Lit as in the game: everything live casts the sun's shadow and takes it. The scenery's shapes cast their own, and the
// spirit, a shadow herself, casts none.
for (const thing of stage.scene.children) {
  if (setting.has(thing)) continue;
  thing.traverse((child) => {
    if (child instanceof Mesh) child.castShadow = child.receiveShadow = true;
  });
}

let frames = 0;
const start = performance.now();
renderer.setAnimationLoop(() => {
  animate(frozen ?? (performance.now() - start) / 1000);
  renderer.render(stage.scene, stage.camera);
  frames += 1;
  if (frames === 10) document.title = `ready ${view} ${id ?? ""}`;
});

// A hop, cycle 0 to 2: a third of a cell long and a quarter of a second in the air, then a rest; squash on landing,
// stretch in the air. All by the instance's transform: the mesh itself never changes.
function hop(cycle: number): { height: number; scale: Vector3; air: number } {
  const air = cycle < 0.55 ? cycle / 0.55 : -1;
  const height = air >= 0 ? Math.sin(air * Math.PI) * 0.16 : 0;
  const squash = air < 0 && cycle < 0.75 ? Math.sin(((cycle - 0.55) / 0.2) * Math.PI) * 0.14 : 0;
  const stretch = air >= 0 ? Math.sin(air * Math.PI) * 0.08 : 0;
  return { height, scale: new Vector3(1 + squash * 0.5, 1 - squash + stretch, 1 + squash * 0.5), air };
}
