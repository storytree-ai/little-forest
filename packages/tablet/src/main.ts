import { WebGLRenderer } from "three";

import { buildMeadowPlants } from "@little-forest/look-and-sound/meadow-plants";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createClock } from "@little-forest/meadow/clock";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { startGameLoop } from "./game-loop.ts";
import { guardPage } from "./toddler-page.ts";

guardPage(window);

// A fixed meadow for a picture to be checked against (?seed=7&ticks=600 runs 600 ticks and holds still there;
// &plants=0 leaves the tufts and flowers out, to see the ground's own colours). Otherwise a meadow that lives.
const query = new URLSearchParams(location.search);
const seed = Number(query.get("seed") ?? 1);
const still = query.has("ticks") ? Number(query.get("ticks")) : undefined;

const meadow = createMeadow({ seed });
// Until her hands can plant, a little ring of flowers is planted for her in the middle of the meadow.
const middle = MEADOW_SIZE / 2;
meadow.plant(middle + 0.5, middle + 0.5);
for (let k = 0; k < 6; k += 1) {
  const turn = (k * Math.PI * 2) / 6;
  meadow.plant(middle + 0.5 + Math.cos(turn) * 1.6, middle + 0.5 + Math.sin(turn) * 1.6);
}

const stage = buildMeadowStage();
const plants = buildMeadowPlants(meadow);
if (query.get("plants") !== "0") stage.scene.add(plants.group);
// On a weak tablet GPU the pixels drawn cost more than the things in the scene, so draw at pixel ratio 1 without MSAA.
const renderer = new WebGLRenderer({ antialias: false });
renderer.setPixelRatio(1);
document.body.append(renderer.domElement);

let drawn = -1;
function draw(): void {
  // The meadow changes only on a tick; nothing in it moves between ticks yet, so there is nothing to interpolate.
  if (drawn !== meadow.ticks) {
    stage.paintGrass(meadow.grass);
    plants.update(meadow);
    drawn = meadow.ticks;
  }
  renderer.render(stage.scene, stage.camera);
}

function fit(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  stage.resize(window.innerWidth, window.innerHeight);
  draw();
}

window.addEventListener("resize", fit);
if (still === undefined) {
  startGameLoop(
    {
      get visibilityState() {
        return document.visibilityState;
      },
      addEventListener: (type, listener) => document.addEventListener(type, listener),
      requestAnimationFrame: (callback) => window.requestAnimationFrame(callback),
      cancelAnimationFrame: (handle) => window.cancelAnimationFrame(handle),
    },
    createClock(meadow.tick),
    draw,
  );
} else {
  for (let tick = 0; tick < still; tick += 1) meadow.tick();
}
fit();
