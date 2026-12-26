import { type Camera, CircleGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, OrthographicCamera, Scene, Shape, ShapeGeometry, type Texture, Vector3, type WebGLRenderer } from "three";

import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

import type { ArtKinds } from "./art-kinds.ts";
import { buildEmblemTree, type EmblemTree } from "./emblem-tree.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";

// The emblem tree wherever she is: the map is many screens wide (ADR-0040 D5) and the tree stands by where she starts,
// so once she has walked it out of sight the same tree shows in a small round picture in the top-right corner, live and
// in the same pose: full, green and swaying, or thin, straw and dropping its leaves. Beside the tree itself there is no
// picture, so there is only ever one emblem to point at. It is no button: a tap on it is the forest's under it. It keeps
// its own steady light and sky, so that it reads the same over grass, desert or rain, and only the tree in it changes.

// Its width as a share of the screen's shorter side, and its gap from the corner, in CSS px.
const SHARE = 0.2;
const GAP = 12;
// It grows in as the crown's middle nears the screen's edge and is whole once that is past it (1 is the edge).
const LEAVES_FROM = 0.9;
const GONE_BY = 1.1;

const SKY = "#cfe3ee";
const RIM = "#fffaea";
const GRASS = "#7a9c68";
// How many cells across the round picture is, and how high above the tree's foot its middle.
const CELLS = 3.9;
const MIDDLE = 1.45;

export interface BadgeSquare {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

// Its square on a screen this big, in CSS px from the top left: the one corner with no control in it, and off the
// bottom, where her wrists rest.
export function badgeSquare(width: number, height: number): BadgeSquare {
  const size = Math.round(Math.min(width, height) * SHARE);
  return { x: width - size - GAP, y: GAP, size };
}

// How far the emblem tree has gone out of her sight, 0 in plain view to 1 gone, from its crown's middle in the world.
export function emblemAway(crown: Vector3, camera: Camera): number {
  const { x, y } = crown.clone().project(camera);
  const t = Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(y)) - LEAVES_FROM) / (GONE_BY - LEAVES_FROM)));
  return t * t * (3 - 2 * t);
}

export interface EmblemBadge {
  readonly tree: EmblemTree;
  readonly camera: OrthographicCamera;
  // Draws it this far shown (0 to 1), for this health at this many seconds of real time.
  update(shown: number, health: number, seconds: number): void;
  // Draws it over the frame just rendered, on a screen this many CSS px.
  render(renderer: WebGLRenderer, width: number, height: number): void;
}

export function buildEmblemBadge(kinds: ArtKinds, ramp: Texture): EmblemBadge {
  const scene = new Scene();
  scene.add(new HemisphereLight("#fff8e7", "#9db08a", 1.9));
  const sun = new DirectionalLight("#fffbe8", 1.8);
  sun.position.set(-6, 7, 3);
  scene.add(sun);

  // Seen from the side the forest is seen from, but lower, so the tree stands up in its picture.
  const camera = new OrthographicCamera(-CELLS / 2, CELLS / 2, CELLS / 2, -CELLS / 2, 0.1, 40);
  const elevation = ((ELEVATION_DEGREES * 0.4) / 180) * Math.PI;
  const azimuth = (AZIMUTH_DEGREES / 180) * Math.PI;
  const toward = new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
  camera.position.copy(toward).multiplyScalar(20).add(new Vector3(0, MIDDLE, 0));
  camera.lookAt(0, MIDDLE, 0);
  camera.updateMatrixWorld();

  const picture = new Group();
  scene.add(picture);
  // The round card, behind the tree and square to the camera: a pale rim, sky, and a rise of grass along its foot.
  const card = new Group();
  card.position.copy(toward).multiplyScalar(-8).add(new Vector3(0, MIDDLE, 0));
  card.quaternion.copy(camera.quaternion);
  const reach = CELLS / 2;
  const low = Math.asin(0.5);
  const rim = new Mesh(new CircleGeometry(reach, 64), new MeshBasicMaterial({ color: RIM }));
  const sky = new Mesh(new CircleGeometry(reach * 0.94, 64), new MeshBasicMaterial({ color: SKY }));
  // The part of the sky's circle under a level chord.
  const grass = new Mesh(new ShapeGeometry(new Shape().absarc(0, 0, reach * 0.94, Math.PI + low, 2 * Math.PI - low), 48), new MeshBasicMaterial({ color: GRASS }));
  sky.position.z = 0.1;
  grass.position.z = 0.2;
  card.add(rim, sky, grass);
  const tree = buildEmblemTree(MEADOW_SIZE, kinds, ramp);
  tree.group.position.set(0, 0, 0);
  picture.add(card, tree.group);

  let showing = 0;
  return {
    tree,
    camera,
    update(shown, health, seconds) {
      showing = shown;
      if (shown === 0) return;
      tree.update(health, seconds);
      // It grows and shrinks about its middle.
      picture.scale.setScalar(shown);
      picture.position.y = MIDDLE * (1 - shown);
    },
    render(renderer, width, height) {
      if (showing === 0) return;
      const { x, y, size } = badgeSquare(width, height);
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.setViewport(x, height - y - size, size, size);
      renderer.render(scene, camera);
      renderer.setViewport(0, 0, width, height);
      renderer.autoClear = clears;
    },
  };
}
