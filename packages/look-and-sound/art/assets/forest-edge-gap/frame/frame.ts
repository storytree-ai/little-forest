// The forest edge laid around a framed meadow, through the game's seam on its real stage and camera: the look the
// factory's renderer cannot give a modular piece, which it draws one state at a time. Pieces as make.py lays them out:
// each runs along its z with its meadow side to +X; the edge tiles every 2 cells, the gap takes 3, the corner 1.
// Shot by frame/shoot.ts; any Vite server rooted at packages/look-and-sound shows it live at
// /art/assets/forest-edge-gap/frame/index.html?view=<frame|run>&tool=<blender|sculta>.
//
//   view=frame   a meadow 7 by 8 cells framed by edges and corners, the gap at the back, rabbits by it, at game scale
//   view=run     one straight run, edge, edge, gap, edge, edge, closer, to look for seams
import { Euler, Matrix4, Quaternion, Vector3, WebGLRenderer, type MeshToonMaterial } from "three";

import { allArtKinds, type ArtTool } from "../../../../src/art-kinds.ts";
import { buildMeadowStage, CELLS_ACROSS } from "../../../../src/meadow-stage.ts";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "frame";
const tool = (params.get("tool") ?? "sculta") as ArtTool;
const frozen = params.has("t") ? Number(params.get("t")) : undefined;

const stage = buildMeadowStage(1);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
stage.resize(innerWidth, innerHeight);
const ramp = (stage.ground.material as MeshToonMaterial).gradientMap!;
const { kinds, records } = await allArtKinds(tool);
const rabbitTool = records.find((record) => record.kind === "rabbit")?.drawn;
const rabbits = rabbitTool === undefined ? undefined : (await allArtKinds(rabbitTool)).kinds;

type Piece = [state: "edge" | "edge-corner" | "gap", x: number, z: number, turn: number];
const pieces: Piece[] = [];
// A side of the frame: pieces from one corner to the next along a line, each turned so its +X faces the meadow.
const side = (states: ("edge" | "edge-corner" | "gap")[], start: Vector3, along: Vector3, turn: number) => {
  const pitch = { edge: 2, "edge-corner": 1, gap: 3 };
  let at = 0;
  for (const state of states) {
    const middle = start.clone().addScaledVector(along, at + pitch[state] / 2);
    pieces.push([state, middle.x, middle.z, turn]);
    at += pitch[state];
  }
};

// The frame sits a little towards the viewer, so its far corner shows at the top of the screen.
const shift = view === "frame" ? new Vector3(0.7, 0, 0.7) : new Vector3();
if (view === "frame") {
  // Corners at x = ±3.5, z = ±4; the back-left side (x = -3.5) carries the gap, its meadow side to +X.
  for (const x of [-3.5, 3.5]) for (const z of [-4, 4]) pieces.push(["edge-corner", x, z, 0]);
  side(["edge", "gap", "edge"], new Vector3(-3.5, 0, -3.5), new Vector3(0, 0, 1), 0);
  side(["edge", "edge", "edge"], new Vector3(-3, 0, -4), new Vector3(1, 0, 0), -Math.PI / 2);
  side(["edge", "edge", "edge", "edge-corner"], new Vector3(3.5, 0, -3.5), new Vector3(0, 0, 1), Math.PI);
  side(["edge", "edge", "edge"], new Vector3(-3, 0, 4), new Vector3(1, 0, 0), Math.PI / 2);
} else if (view === "run") {
  side(["edge", "edge", "gap", "edge", "edge"], new Vector3(0, 0, -5.5), new Vector3(0, 0, 1), 0);
  stage.camera.zoom = CELLS_ACROSS / 9;
  stage.camera.updateProjectionMatrix();
} else {
  throw new Error(`no view ${view}`);
}

const missing = () => {
  throw new Error(`no ${tool} forest-edge GLB`);
};
for (const state of ["edge", "edge-corner", "gap"] as const) {
  const mine = pieces.filter((piece) => piece[0] === state);
  const mesh = kinds.draw("forest-edge", state, mine.length, missing, ramp);
  mine.forEach(([, x, z, turn], i) => mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(x, 0, z).add(shift), new Quaternion().setFromEuler(new Euler(0, turn, 0)), new Vector3(1, 1, 1))));
  stage.scene.add(mesh);
}
if (rabbits && view === "frame") {
  // Two rabbits coming in through the gap, for scale.
  const herd = rabbits.draw("rabbit", "default", 2, missing, ramp);
  [[-2.6, 0.2, 0.2], [-1.5, -0.7, -0.4]].forEach(([x, z, turn], i) => herd.setMatrixAt(i, new Matrix4().compose(new Vector3(x, 0, z).add(shift), new Quaternion().setFromEuler(new Euler(0, turn!, 0)), new Vector3(1, 1, 1))));
  stage.scene.add(herd);
}

let frames = 0;
const start = performance.now();
renderer.setAnimationLoop(() => {
  kinds.tick(frozen ?? (performance.now() - start) / 1000);
  renderer.render(stage.scene, stage.camera);
  frames += 1;
  if (frames === 10) document.title = `ready ${view}`;
});
