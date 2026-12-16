// The stage renderer: draws an asset through the game's own seam (src/art-kinds.ts) on the game's real meadow stage,
// under its fixed camera, toon bands and lights. pnpm art render|lineup screenshot it; any Vite server rooted at
// packages/look-and-sound shows it live at /art/render/index.html?view=<view>&id=<id>&tool=<blender|sculta>.
//
//   view=close        one, close up (2.2 cells across the screen)
//   view=game         a few, at game scale (the game's 14 cells across)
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
//   view=lineup       every accepted asset (and this one) in a row at true relative scale, on the meadow
//   view=frame        modular scenery (an asset.json with a layout): a meadow framed by its pieces, the opening at the
//                     back, two rabbits by it, at game scale, the way the eye meets the edge
//   view=run          modular scenery: one straight run, run, run, opening, run, run, closer, to look for seams
//
// &tool picks the version (each asset's drawn one if none is named; the line-up always shows drawn versions).
// &state=<state> draws that state in the one-state views (the size state if none is named).
// &t=<seconds> freezes the clock for a screenshot; without it the herd moves.
import { Box3, BufferAttribute, Color, Euler, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3, WebGLRenderer, type MeshToonMaterial } from "three";

import { allArtKinds, type ArtKinds, type ArtRecord, type ArtTool } from "../../src/art-kinds.ts";
import { buildMeadowStage, CELLS_ACROSS, ELEVATION_DEGREES } from "../../src/meadow-stage.ts";
import { framePieces, growthRow, herdOf, meadowSpread, rowAlong, runPieces, seeded, type Layout, type Piece, type Spread } from "./shots.ts";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "herd";
const id = params.get("id");
const tool = (params.get("tool") ?? undefined) as ArtTool | undefined;
const frozen = params.has("t") ? Number(params.get("t")) : undefined;

const stage = buildMeadowStage(1);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
stage.resize(innerWidth, innerHeight);
const ramp = (stage.ground.material as MeshToonMaterial).gradientMap!;

const { kinds, records } = await allArtKinds(view === "lineup" ? undefined : tool);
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
const at = (record: ArtRecord, position: Vector3, turn: number, from: ArtKinds = kinds, state = shown(record)) => {
  const herd = from.draw(record.kind, state, 1, missing, ramp);
  herd.setMatrixAt(0, new Matrix4().compose(position, new Quaternion().setFromEuler(new Euler(0, turn, 0)), new Vector3(1, 1, 1)));
  stage.scene.add(herd);
  return herd;
};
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

if (view === "close" || view === "silhouette") {
  const herd = at(subject!, new Vector3(), QUARTER);
  zoomTo(Math.max(2.2, subject!.size.cells * 2.9), new Vector3(0, subject!.size.along === "height" ? subject!.size.cells / 2 : subject!.size.cells * 0.45, 0));
  if (view === "silhouette") {
    stage.scene.background = new Color("#ffffff");
    stage.ground.visible = false;
    herd.material = new MeshBasicMaterial({ color: "#000000" });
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
    states.map((state) => new Box3().setFromBufferAttribute(byTool![tool].geometry(subject!.kind, state, missing).getAttribute("position") as BufferAttribute)),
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
        new Quaternion().setFromEuler(new Euler(0, QUARTER, 0)),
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
      new Quaternion().setFromEuler(new Euler(0, QUARTER, 0)),
      pose.scale,
    ));
  });
  zoomTo(subject!.size.cells * 7.5, new Vector3(0, subject!.size.cells * 0.5, 0));
  animate = () => kinds.tick(Math.PI / 2 / 1.8);
} else if (view === "lineup") {
  // Accepted assets, then this one if it is not yet accepted, left to right at true relative scale.
  const row = records.filter((record) => record.status === "accepted" && record.id !== id);
  if (subject) row.push(subject);
  const { centres, total } = rowAlong(row.map((record) => Math.max(0.4, record.size.cells)), 0.35);
  row.forEach((record, i) => at(record, right.clone().multiplyScalar(centres[i]!), QUARTER));
  const tallest = Math.max(...row.map((record) => record.size.cells));
  zoomTo(Math.max(3, total * 1.6, tallest * 3), new Vector3(0, tallest * 0.4, 0));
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
  const boxes = row.map(({ record, state, from }) => new Box3().setFromObject(new Mesh(from.geometry(record.kind, state, missing))));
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
      turn.setFromEuler(new Euler(0, heading, 0));
      herd.setMatrixAt(i, matrix.compose(position, turn, pose.scale));
    });
    herd.instanceMatrix.needsUpdate = true;
    kinds.tick(seconds);
  };
} else {
  throw new Error(`no view ${view}`);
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
