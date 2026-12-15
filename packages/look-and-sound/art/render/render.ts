// The stage renderer: draws an asset through the game's own seam (src/art-kinds.ts) on the game's real meadow stage,
// under its fixed camera, toon bands and lights. pnpm art render|lineup screenshot it; any Vite server rooted at
// packages/look-and-sound shows it live at /art/render/index.html?view=<view>&id=<id>.
//
//   view=close        one, close up (2.2 cells across the screen)
//   view=game         a few, at game scale (the game's 14 cells across)
//   view=silhouette   one, close up, flat black on white: does the shape read without its colours?
//   view=lineup       every accepted asset (and this one) in a row at true relative scale, on the meadow
//   view=herd         many as one InstancedMesh at game scale, animals hopping by their instance transforms
//
// &t=<seconds> freezes the clock for a screenshot; without it the herd moves.
import { Color, Euler, Matrix4, MeshBasicMaterial, Quaternion, Vector3, WebGLRenderer, type MeshToonMaterial } from "three";

import { allArtKinds, type ArtRecord } from "../../src/art-kinds.ts";
import { buildMeadowStage, CELLS_ACROSS } from "../../src/meadow-stage.ts";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "herd";
const id = params.get("id");
const frozen = params.has("t") ? Number(params.get("t")) : undefined;

const stage = buildMeadowStage(1);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
stage.resize(innerWidth, innerHeight);
const ramp = (stage.ground.material as MeshToonMaterial).gradientMap!;

const { kinds, records } = await allArtKinds();
const subject = records.find((record) => record.id === id);
if (id !== null && subject === undefined) throw new Error(`no asset ${id}`);
const sizeState = (record: ArtRecord) => record.size.state ?? record.states[0]!;
const missing = () => {
  throw new Error("no placeholder in the art renderer: every asset drawn here has a GLB");
};

stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const towardViewer = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
const at = (record: ArtRecord, position: Vector3, turn: number) => {
  const herd = kinds.draw(record.kind, sizeState(record), 1, missing, ramp);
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
} else if (view === "lineup") {
  // Accepted assets, then this one if it is not yet accepted, left to right at true relative scale.
  const row = records.filter((record) => record.status === "accepted" && record.id !== id);
  if (subject) row.push(subject);
  const gap = 0.35;
  const widths = row.map((record) => Math.max(0.4, record.size.cells));
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * (row.length - 1);
  let along = -total / 2;
  row.forEach((record, i) => {
    at(record, right.clone().multiplyScalar(along + widths[i]! / 2), QUARTER);
    along += widths[i]! + gap;
  });
  const tallest = Math.max(...row.map((record) => record.size.cells));
  zoomTo(Math.max(3, total * 1.6, tallest * 3), new Vector3(0, tallest * 0.4, 0));
} else if (view === "herd") {
  const count = Number(params.get("count") ?? 40);
  const herd = kinds.draw(subject!.kind, sizeState(subject!), count, missing, ramp);
  stage.scene.add(herd);
  const random = seeded(7);
  const things = Array.from({ length: count }, () => ({
    x: (random() - 0.5) * 11,
    z: (random() - 0.5) * 7,
    heading: random() * Math.PI * 2,
    phase: random() * 10,
  }));
  // Spread over the screen's shape rather than a square: x along the screen, z towards the viewer.
  const hops = subject!.category === "animal";
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const scale = new Vector3();
  const position = new Vector3();
  animate = (seconds) => {
    things.forEach((thing, i) => {
      // A hop is a third of a cell long and a quarter of a second in the air, then a rest; squash on landing,
      // stretch in the air. All by the instance's transform: the mesh itself never changes.
      const cycle = (seconds * 1.4 + thing.phase) % 2;
      const air = hops && cycle < 0.55 ? cycle / 0.55 : -1;
      const height = air >= 0 ? Math.sin(air * Math.PI) * 0.16 : 0;
      const squash = air < 0 && cycle < 0.75 ? Math.sin(((cycle - 0.55) / 0.2) * Math.PI) * 0.14 : 0;
      const stretch = air >= 0 ? Math.sin(air * Math.PI) * 0.08 : 0;
      const travelled = hops ? (Math.floor((seconds * 1.4 + thing.phase) / 2) + Math.min(1, Math.max(0, air))) * 0.3 : 0;
      const heading = thing.heading + Math.sin(travelled * 0.7) * 0.6;
      position.copy(right).multiplyScalar(thing.x).addScaledVector(towardViewer, thing.z);
      position.x += Math.cos(heading) * (travelled % 3);
      position.z -= Math.sin(heading) * (travelled % 3);
      position.y = height;
      turn.setFromEuler(new Euler(0, heading, 0));
      scale.set(1 + squash * 0.5, 1 - squash + stretch, 1 + squash * 0.5);
      herd.setMatrixAt(i, matrix.compose(position, turn, scale));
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

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
