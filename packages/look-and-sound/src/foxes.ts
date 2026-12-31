// What it is for on the screen: contract_a92343ccd5e0 (docs/screen-language.md, ADR-0058).
import { BoxGeometry, CircleGeometry, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, SphereGeometry, type Texture, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { CARRYING, COMING_OUT, CUBS, DASHING, DEN_FACES, FAMILIES_MOST, type Fox, type Foxes, GOING_IN, HOLDING, LEAP_SECONDS, LEAVING, POUNCING, SEARCHING, SHOOED, SITTING, STALKING, VISITING, WATCHING } from "@little-forest/animals/foxes";
import { TICK_SECONDS } from "@little-forest/meadow/clock";

import type { ArtKinds } from "./art-kinds.ts";
import { CUB_SHORT, type FoxDoes, foxMoves, poseFox } from "./fox-moves.ts";
import { coloured } from "./shapes.ts";
import { placeThought, THOUGHT_KIND, thoughtGeometry } from "./thoughts.ts";

// The foxes as drawn (animals' foxes.ts), through the art seam: the fox and its den from the art factory, or plain shapes in
// code while there are none. Its cubs are the same fox, small, with a cub's big head and short legs, so all of them are one
// instanced mesh. A fox goes into its den's dark mouth till the mound hides all of it. In the first hunt's scene the cubs
// show their hunger in a thought over them, of an empty bowl (thoughts.ts); and while the forest waits for her
// tap, a soft ring breathes round the rabbit.
export const FOX_KIND = "fox";
export const DEN_KIND = "den";
export const CUB_SIZE = 0.5;
export const LEAP_HEIGHT = 0.5;
// The den's foot goes this far into the ground, so it sits into it.
const DEN_SUNK = 0.05;
const DENS_DRAWN = 12;
// Going in, the last of a fox goes this far on past the den's middle, this much smaller, all of it out of sight.
const DEEPER = 0.3;
const SMALLER = 0.65;
const BOWL_HIGH = 0.85;

export interface DrawnFoxes {
  readonly group: Group;
  readonly foxes: InstancedMesh;
  readonly dens: InstancedMesh;
  readonly shadows: InstancedMesh;
  readonly bowls: InstancedMesh;
  readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  place(foxes: Foxes, alpha: number, seconds: number): void;
}

export function buildFoxes(kinds: ArtKinds, ramp: Texture, meadowSize: number, ground: (x: number, y: number) => number = () => 0): DrawnFoxes {
  const most = FAMILIES_MOST * (1 + CUBS);
  const drawn = kinds.draw(FOX_KIND, "default", most, foxGeometry, ramp);
  const dens = kinds.draw(DEN_KIND, "default", DENS_DRAWN, denGeometry, ramp);
  const bowls = kinds.draw(THOUGHT_KIND, "bowl", 1, thoughtGeometry, ramp);
  const shadows = new InstancedMesh(new CircleGeometry(0.34, 16).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#2f4f1f", transparent: true, opacity: 0.25, depthWrite: false }), most);
  const ring = new Mesh(new RingGeometry(0.5, 0.62, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#fdf6e3", transparent: true, opacity: 0, depthWrite: false }));
  ring.visible = false;
  for (const mesh of [drawn, dens, bowls, shadows]) {
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
  }
  const group = new Group();
  group.add(dens, shadows, drawn, bowls, ring);

  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler(0, 0, 0, "YZX");
  const size = new Vector3();
  const moves = foxMoves();
  let count = 0;
  // When the cubs' thought came, while they have it.
  let hungrySince: number | undefined;

  function one(id: number, does: FoxDoes, x: number, y: number, heading: number, big: number, inside: number, up: number, tip: number, floor: number, seconds: number): void {
    const cub = big < 1;
    const { pose, faces, lift } = moves.pose(id, does, x, y, big, -heading, seconds);
    const shown = big * (1 - (1 - SMALLER) * inside);
    turn.setFromEuler(euler.set(0, faces, pose.pitch + tip));
    matrix.compose(at.set(x - half, floor + up + (lift - pose.sunk - (cub ? CUB_SHORT : 0)) * shown, y - half), turn, size.setScalar(shown));
    drawn.setMatrixAt(count, matrix);
    poseFox(drawn, count, pose, cub);
    shadows.setMatrixAt(count, matrix.compose(at.set(x - half, floor + 0.02, y - half), turn.identity(), size.setScalar(inside > 0 ? 0 : big / (1 + 2 * up))));
    count += 1;
  }

  function place(foxes: Foxes, alpha: number, seconds: number): void {
    count = 0;
    if (moves.known > 3 * most) moves.keep(new Set(foxes.foxes.flatMap((fox) => [0, 1, 2, 3].map((k) => fox.id * 8 + k))));
    for (const fox of foxes.foxes) {
      const scene = foxes.scene?.fox.id === fox.id ? foxes.scene : undefined;
      const under = fox.lastUnder + (fox.under - fox.lastUnder) * alpha;
      if (under < 1) {
        const [x, y] = [fox.lastX + (fox.x - fox.lastX) * alpha, fox.lastY + (fox.y - fox.lastY) * alpha];
        // Past the mouth, out of sight, it goes on a little deeper and smaller.
        const inside = Math.max(0, (under - 0.45) / 0.55);
        const [dx, dy] = [Math.cos(DEN_FACES) * DEEPER * inside, Math.sin(DEN_FACES) * DEEPER * inside];
        const leapt = fox.state === POUNCING ? Math.min(1, Math.max(0, (fox.since - TICK_SECONDS * (1 - alpha)) / LEAP_SECONDS)) : 0;
        const floor = under > 0 ? ground(fox.den.x, fox.den.y) * under + ground(x, y) * (1 - under) : ground(x, y);
        one(fox.id * 8, doing(fox), x - dx, y - dy, fox.heading, 1, inside, LEAP_HEIGHT * Math.sin(Math.PI * leapt), leapt > 0 ? 0.55 * Math.cos(Math.PI * leapt) : 0, floor, seconds);
      }
      fox.cubs.forEach((cub, k) => {
        const out = cub.lastOut + (cub.out - cub.lastOut) * alpha;
        if (out <= 0.02) return;
        const [x, y] = [cub.lastX + (cub.x - cub.lastX) * alpha, cub.lastY + (cub.y - cub.lastY) * alpha];
        const still = Math.hypot(cub.x - cub.lastX, cub.y - cub.lastY) < 0.005;
        const wants = scene !== undefined && (scene.phase === "cubs" || scene.phase === "ask" || scene.phase === "give");
        one(fox.id * 8 + 1 + k, still ? (wants ? "beg" : k === 1 ? "sit" : "stand") : "go", x, y, cub.heading, CUB_SIZE, 0, 0, 0, ground(x, y), seconds);
      });
    }
    const { scene } = foxes;
    const asking = scene?.phase === "ask";
    const hungry = asking || (scene?.phase === "cubs" && scene.since > 1.8);
    hungrySince = hungry ? (hungrySince ?? seconds) : undefined;
    if (hungrySince !== undefined) {
      const { x, y } = scene!.fox.cubs[1]!;
      bowls.setMatrixAt(0, placeThought(matrix, x - half, ground(x, y) + BOWL_HIGH, y - half, seconds - hungrySince, seconds));
    }
    ring.visible = asking;
    if (asking) {
      const { x, y } = scene.rabbit;
      const breath = 0.5 + 0.5 * Math.sin(seconds * 3.4);
      ring.position.set(x - half, ground(x, y) + 0.06, y - half);
      ring.scale.setScalar(1 + 0.28 * breath);
      ring.material.opacity = 0.9 - 0.45 * breath;
    }
    const shown = Math.min(foxes.dens.length, DENS_DRAWN);
    for (let den = 0; den < shown; den += 1) {
      const { x, y } = foxes.dens[foxes.dens.length - 1 - den]!;
      dens.setMatrixAt(den, matrix.compose(at.set(x - half, ground(x, y) - DEN_SUNK, y - half), turn.setFromEuler(euler.set(0, -DEN_FACES, 0)), size.setScalar(1)));
    }
    drawn.count = shadows.count = count;
    dens.count = shown;
    bowls.count = hungry ? 1 : 0;
    for (const mesh of [drawn, dens, bowls, shadows]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { group, foxes: drawn, dens, shadows, bowls, ring, place };
}

// What a fox is doing, of the things it has a pose for (fox-moves.ts).
function doing(fox: Fox): FoxDoes {
  const moving = Math.hypot(fox.x - fox.lastX, fox.y - fox.lastY) > 0.01;
  switch (fox.state) {
    case STALKING: return "stalk";
    case SHOOED:
    case WATCHING: return "crouch";
    case DASHING: return moving ? "go" : "crouch";
    case POUNCING: return "leap";
    case HOLDING:
    case CARRYING: return "carry";
    case SEARCHING: return "seek";
    case GOING_IN:
    case COMING_OUT: return "duck";
    case VISITING:
    case SITTING: return moving ? "go" : "sit";
    case LEAVING: return "go";
    default: return moving ? "go" : "stand";
  }
}

// A plain fox and a plain den, while there are no accepted assets.
export function foxGeometry(): ReturnType<typeof mergeGeometries> {
  return mergeGeometries([
    coloured(new SphereGeometry(0.17, 12, 8).scale(1.9, 0.9, 0.8).translate(0, 0.42, 0), "#c4703f"),
    coloured(new SphereGeometry(0.17, 12, 8).translate(0.46, 0.64, 0), "#c4703f"),
    coloured(new SphereGeometry(0.1, 10, 6).scale(2.3, 1, 1).translate(-0.52, 0.42, 0), "#c4703f"),
    ...[[0.22, 0.08], [0.22, -0.08], [-0.2, 0.08], [-0.2, -0.08]].map(([x, z]) => coloured(new BoxGeometry(0.07, 0.36, 0.07).translate(x!, 0.18, z!), "#6b4a35")),
  ])!;
}

export function denGeometry(): ReturnType<typeof mergeGeometries> {
  return mergeGeometries([
    coloured(new SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.1, 0, 0), "#a89683"),
    coloured(new CircleGeometry(0.38, 20).rotateY(Math.PI / 2).rotateZ(0.5).translate(0.72, 0.4, 0), "#332421"),
  ])!;
}
