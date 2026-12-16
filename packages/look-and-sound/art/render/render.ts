// The stage renderer: draws an asset through the game's own seam (src/art-kinds.ts) on the game's real meadow stage,
// under its fixed camera, toon bands and lights. pnpm art render|lineup screenshot it; any Vite server rooted at
// packages/look-and-sound shows it live at /art/render/index.html?view=<view>&id=<id>&tool=<blender|sculta>.
//
//   view=close        one, close up (2.2 cells across the screen)
//   view=game         a few, at game scale (the game's 14 cells across)
//   view=silhouette   one, close up, flat black on white: does the shape read without its colours?
//   view=herd         many as one InstancedMesh at game scale, animals hopping by their instance transforms
//   view=hop          one animal at five moments of a hop, close up, its sway at full swing: how it animates; a plant,
//                     which does not hop, at its sway's full swing one way, at rest and full swing the other way
//   view=beside-close both tools' versions side by side, close up (Blender's on the left, Sculta's on the right)
//   view=beside-game  both tools' versions, a few of each, at game scale (Blender's on the left)
//   view=states-close every growth state of one asset in a row at true relative size, close up, each tool's version
//                     its own row (Blender's above, Sculta's below)
//   view=states-game  the same rows at game scale
//   view=lineup       every accepted asset (and this one) in each of its states at true relative scale, on the meadow:
//                     animals and plants in front, trees and the forest edge behind
//   view=lineup-close the animals and plants of the line-up alone, nearer
//   view=scene        an in-game scene at game scale: the forest edge and its gap, trees, and the research pass's
//                     counts of animals and plants (shots.ts's SCENE_COUNTS), all in their drawn versions
//
// &tool picks the version (each asset's drawn one if none is named; the line-up always shows drawn versions).
// &t=<seconds> freezes the clock for a screenshot; without it the herd moves.
import { Box3, BufferAttribute, CircleGeometry, Color, Euler, Mesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, WebGLRenderer, type MeshToonMaterial } from "three";

import { allArtKinds, type ArtKinds, type ArtRecord, type ArtTool } from "../../src/art-kinds.ts";
import { SPIRIT_SCALE } from "../../src/forest-spirit.ts";
import { buildMeadowStage, CELLS_ACROSS, ELEVATION_DEGREES } from "../../src/meadow-stage.ts";
import { rowAlong, SCENE_COUNTS } from "./shots.ts";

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

const { kinds, records } = await allArtKinds(view.startsWith("lineup") || view === "scene" ? undefined : tool);
const byTool: Record<ArtTool, ArtKinds> | undefined = view.startsWith("beside-") || view.startsWith("states-")
  ? { blender: (await allArtKinds("blender")).kinds, sculta: (await allArtKinds("sculta")).kinds }
  : undefined;
const subject = records.find((record) => record.id === id);
if (id !== null && subject === undefined) throw new Error(`no asset ${id}`);
const sizeState = (record: ArtRecord) => record.size.state ?? record.states[0]!;
const missing = () => {
  throw new Error("no placeholder in the art renderer: every asset drawn here has a GLB");
};

stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const towardViewer = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
const at = (record: ArtRecord, position: Vector3, turn: number, from: ArtKinds = kinds) => {
  const herd = from.draw(record.kind, sizeState(record), 1, missing, ramp);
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
  const geometry = kinds.geometry(subject!.kind, sizeState(subject!), missing);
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
} else if (view === "lineup" || view === "lineup-close") {
  // Every accepted asset (and this one, if not yet accepted) in each of its states, at true relative scale: the
  // animals and plants in the front row, the trees and the forest edge in a row behind, standing far enough back that
  // they show whole above it. lineup-close is the front row alone, nearer.
  const accepted = records.filter((record) => record.status === "accepted" && record.id !== id);
  if (subject) accepted.push(subject);
  const order = ["animal", "plant", "tree", "scenery"];
  accepted.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  const small = (record: ArtRecord) => record.category === "animal" || record.category === "plant";
  const rows = (view === "lineup-close" ? [accepted.filter(small)] : [accepted.filter((record) => !small(record)), accepted.filter(small)])
    .map((row) => row.flatMap((record) => record.states.map((state) => {
      const box = new Box3().setFromBufferAttribute(kinds.geometry(record.kind, state, missing).getAttribute("position") as BufferAttribute);
      return { record, state, box, width: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) };
    })))
    .filter((row) => row.length > 0);
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  const gap = view === "lineup-close" ? 0.2 : 0.3;
  const front = rows[rows.length - 1]!;
  const frontTallest = Math.max(...front.map((thing) => thing.box.max.y));
  const behind = rows.length > 1 ? frontTallest / Math.tan(elevation) + Math.max(...rows.flat().map((thing) => thing.width)) * 0.6 + 0.3 : 0;
  let widest = 0;
  rows.forEach((row, r) => {
    const { centres, total } = rowAlong(row.map((thing) => thing.width), gap);
    widest = Math.max(widest, total);
    const depth = (r - (rows.length - 1) / 2) * behind;
    row.forEach((thing, i) => {
      const herd = kinds.draw(thing.record.kind, thing.state, 1, missing, ramp);
      herd.setMatrixAt(0, new Matrix4().compose(
        right.clone().multiplyScalar(centres[i]!).addScaledVector(towardViewer, depth),
        new Quaternion().setFromEuler(new Euler(0, QUARTER, 0)),
        new Vector3(1, 1, 1),
      ));
      stage.scene.add(herd);
    });
  });
  const tallest = Math.max(...rows.flat().map((thing) => thing.box.max.y));
  const high = behind * Math.sin(elevation) + tallest * Math.cos(elevation);
  zoomTo(Math.max(3, widest * 1.12, high * (innerWidth / innerHeight) * 1.3), new Vector3(0, tallest * 0.35, 0));
} else if (view === "scene") {
  // An in-game scene at the game's own scale: two sides of the forest edge round the back with the gap in one, a few
  // trees, and the research pass's counts of plants and animals (SCENE_COUNTS) on a lush meadow, frozen mid-hop.
  const random = seeded(11);
  const place = (kind: string, state: string, matrices: Matrix4[]) => {
    const herd = kinds.draw(kind, state, matrices.length, missing, ramp);
    matrices.forEach((matrix, i) => herd.setMatrixAt(i, matrix));
    stage.scene.add(herd);
  };
  const turned = (x: number, y: number, z: number, turn: number, scale = new Vector3(1, 1, 1)) =>
    new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), scale);
  // The meadow's back corner at (-5, -5), shifted towards the viewer so it shows at the top of the screen. Edge pieces
  // run along their z with their meadow side to +X (forest-edge-gap/frame says how they tile).
  const shift = new Vector3(1.6, 0, 1.6);
  const pieces: Record<string, Matrix4[]> = { edge: [], "edge-corner": [], gap: [] };
  const pitch: Record<string, number> = { edge: 2, "edge-corner": 1, gap: 3 };
  const side = (states: string[], start: Vector3, along: Vector3, turn: number) => {
    let run = 0;
    for (const state of states) {
      const middle = start.clone().addScaledVector(along, run + pitch[state]! / 2).add(shift);
      pieces[state]!.push(turned(middle.x, 0, middle.z, turn));
      run += pitch[state]!;
    }
  };
  pieces["edge-corner"]!.push(turned(-5 + shift.x, 0, -5 + shift.z, 0));
  side(["edge", "gap", "edge", "edge", "edge"], new Vector3(-5, 0, -4.5), new Vector3(0, 0, 1), 0);
  side(["edge", "edge", "edge", "edge", "edge", "edge"], new Vector3(-4.5, 0, -5), new Vector3(1, 0, 0), -Math.PI / 2);
  for (const [state, matrices] of Object.entries(pieces)) place("forest-edge", state, matrices);
  const trees: [state: string, x: number, z: number][] = [["grown", -3.0, 3.4], ["grown", 2.2, -3.3], ["young", -0.6, -3.2], ["grown", 4.6, 3.6], ["sapling", 0.8, 1.2], ["young", -3.2, 5.4]];
  const treeAt = trees.map(([, x, z]) => new Vector3(x, 0, z).add(shift));
  trees.forEach(([state], i) => place("tree", state, [turned(treeAt[i]!.x, 0, treeAt[i]!.z, random() * 6)]));
  // A spot on the meadow that shows on screen, clear of the edge and the trees' trunks.
  const spot = (near?: Vector3, spread = 0): Vector3 => {
    for (;;) {
      const p = near ? near.clone().add(new Vector3((random() - 0.5) * spread, 0, (random() - 0.5) * spread)) : new Vector3(random() * 14 - 4.4, 0, random() * 14 - 4.4).add(shift);
      const across = p.dot(right);
      const toward = p.dot(towardViewer) * Math.sin((ELEVATION_DEGREES * Math.PI) / 180);
      const inside = p.x - shift.x > -4.3 && p.z - shift.z > -4.3;
      if (inside && Math.abs(across) < 6.9 && Math.abs(toward) < 4.3 && treeAt.every((tree) => tree.distanceTo(p) > 0.75)) return p;
    }
  };
  const patches = Array.from({ length: 7 }, () => spot());
  for (const { kind, state, count } of SCENE_COUNTS) {
    if (kind === "spirit" || kind === "rabbit" || kind === "bee") continue;
    place(kind, state, Array.from({ length: count }, () => {
      const p = kind === "flower" ? spot(patches[Math.floor(random() * patches.length)], 2.6) : spot();
      return turned(p.x, 0, p.z, random() * 6.3);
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
    return turned(p.x, 0.35 + random() * 0.3, p.z, random() * 6.3);
  }));
  // The spirit as the game draws it (src/forest-spirit.ts): a little larger than its figure, hovering over its shadow.
  const spirit = new Vector3(1.4, 0, 1.8);
  place("spirit", "default", [turned(spirit.x, 0.35, spirit.z, QUARTER, new Vector3().setScalar(SPIRIT_SCALE))]);
  const shadow = new Mesh(new CircleGeometry(0.22, 16).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#2f4f1f", transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.position.set(spirit.x, 0.1, spirit.z);
  shadow.scale.setScalar(1 / 1.35);
  stage.scene.add(shadow);
  animate = () => kinds.tick(Math.PI / 2 / 1.8);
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
  const position = new Vector3();
  animate = (seconds) => {
    things.forEach((thing, i) => {
      const cycle = (seconds * 1.4 + thing.phase) % 2;
      const pose = hops ? hop(cycle) : { height: 0, scale: new Vector3(1, 1, 1), air: -1 };
      const travelled = hops ? (Math.floor((seconds * 1.4 + thing.phase) / 2) + Math.min(1, Math.max(0, pose.air))) * 0.3 : 0;
      const heading = thing.heading + Math.sin(travelled * 0.7) * 0.6;
      position.copy(right).multiplyScalar(thing.x).addScaledVector(towardViewer, thing.z);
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
