import { type MeshToonMaterial, WebGLRenderer } from "three";

import { createAim } from "@little-forest/hands/aim";
import { createPlay } from "@little-forest/hands/play";
import { createSpirit } from "@little-forest/hands/spirit";
import { startOverButton, startOverFirst } from "@little-forest/hands/start-over";
import { mountStartOver } from "@little-forest/hands/start-over-view";
import { createTapReader, listenForTaps } from "@little-forest/hands/taps";
import { createTray, trayFirst } from "@little-forest/hands/tray";
import { mountTray } from "@little-forest/hands/tray-view";
import { gameArtKinds } from "@little-forest/look-and-sound/art-kinds";
import { buildBees } from "@little-forest/look-and-sound/bees";
import { buildEmblemTree } from "@little-forest/look-and-sound/emblem-tree";
import { buildForestEdge } from "@little-forest/look-and-sound/forest-edge";
import { applyMood, forestMood } from "@little-forest/look-and-sound/forest-mood";
import { buildForestSpirit } from "@little-forest/look-and-sound/forest-spirit";
import { buildMeadowPlants } from "@little-forest/look-and-sound/meadow-plants";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { buildRabbits } from "@little-forest/look-and-sound/rabbits";
import { buildWeather } from "@little-forest/look-and-sound/weather";
import { createClock } from "@little-forest/meadow/clock";
import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { createForest } from "./forest.ts";
import { startGameLoop } from "./game-loop.ts";
import { guardPage } from "./toddler-page.ts";

guardPage(window);

// A fixed meadow for a picture to be checked against (?seed=7&ticks=600 runs 600 ticks and holds the meadow still
// there, though the spirit still floats where she taps; &plants=0 leaves the tufts, flowers, animals, forest edge, spirit
// and tray out, to see the ground's own colours). Otherwise a meadow that lives. A held meadow can be moved on by a picture check through
// window.littleForest.advance(ticks).
const query = new URLSearchParams(location.search);
const seed = Number(query.get("seed") ?? 1);
const still = query.has("ticks") ? Number(query.get("ticks")) : undefined;

// The meadow, the bees and rabbits that come to it by themselves, and its health, read each tick.
const forest = createForest(seed);
const { meadow, bees, rabbits, health } = forest;
const tick = (): void => forest.tick();
const stage = buildMeadowStage();
const plants = buildMeadowPlants(meadow);
const ground = query.get("plants") === "0";
if (!ground) stage.scene.add(plants.group);
const kinds = await gameArtKinds();
const ramp = (stage.ground.material as MeshToonMaterial).gradientMap!;
const spirit = createSpirit(MEADOW_SIZE / 2, MEADOW_SIZE / 2);
const figure = buildForestSpirit(kinds, ramp, MEADOW_SIZE);
if (!ground) stage.scene.add(figure.group);
const edge = buildForestEdge(kinds, ramp, MEADOW_SIZE);
const flying = buildBees(kinds, ramp, MEADOW_SIZE);
const hopping = buildRabbits(kinds, ramp, MEADOW_SIZE);
// The emblem tree a parent can point at: full and bright while the forest is balanced, drooping and dropping its
// leaves as it wobbles; and the light over everything, warm or muted, or dusk once the meadow has collapsed.
const emblem = buildEmblemTree(ramp, MEADOW_SIZE);
if (!ground) stage.scene.add(edge.group, hopping.group, flying.group, emblem.group);
const weather = buildWeather(MEADOW_SIZE);
stage.scene.add(weather.group);
// On a weak tablet GPU the pixels drawn cost more than the things in the scene, so draw at pixel ratio 1 without MSAA.
const renderer = new WebGLRenderer({ antialias: false });
renderer.setPixelRatio(1);
document.body.append(renderer.domElement);

// Her hands: a tap, read forgivingly, on the tray chooses seed, rain or sun; on the meadow it sends the spirit floating
// there to plant (or make what she planted wiggle), to rain or to shine.
// Real time, unless a picture check has frozen it so two pictures of a held meadow differ only in what it changed.
let frozen: number | undefined;
const seconds = (): number => frozen ?? performance.now() / 1000;
const aim = createAim(stage.camera, meadow);
const play = createPlay(
  meadow,
  spirit,
  (flower) => plants.wiggle(flower, seconds()),
  () => (drawn = -1),
  (tool, x, y) => {
    if (tool === "rain") weather.rain(x, y, seconds());
    else weather.shine(x, y, seconds());
  },
);
const tray = createTray();
const trayView = mountTray(document.body);
trayView.visible(!ground);
// Once the meadow has collapsed and dusk has fallen it rests, and a seed in a hand shows: a tap on it starts over.
const startOver = mountStartOver(document.body);
const resting = (): boolean => health.collapsed && health.dusk >= 1;
// After starting over, dawn comes up over a few seconds, the tree leafing out again, rather than all at once.
const DAWN_SECONDS = 2.5;
let dawnAt = -Infinity;
let healthBefore = 1;
function restart(): void {
  healthBefore = health.health;
  forest.restart();
  dawnAt = seconds();
  drawn = -1;
  reader.sceneChanged(performance.now());
}
const reader = createTapReader(
  startOverFirst(
    resting,
    () => startOverButton(window.innerWidth, window.innerHeight),
    restart,
    trayFirst(tray, (x, y, tool) => {
      const target = aim(x, y, window.innerWidth, window.innerHeight);
      if (target !== undefined) play.tap(target, tool);
    }),
  ),
  window.innerHeight,
);
listenForTaps(renderer.domElement, reader);
// Coming back to the page, the scene has changed under her finger: a touch in the first moment is a holdover.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") reader.sceneChanged(performance.now());
});
// For the picture checks: what the meadow and the spirit hold, to set what is seen against.
if (still !== undefined) {
  Object.assign(window, {
    littleForest: {
      meadow,
      bees,
      rabbits,
      health,
      restart,
      spirit,
      tray,
      advance(ticks: number) {
        for (let step = 0; step < ticks; step += 1) tick();
      },
      // Hides or shows the tufts, flowers, animals, forest edge, emblem tree, spirit and tray, to see the ground's own colours.
      showPlants(shown: boolean) {
        plants.group.visible = figure.group.visible = edge.group.visible = flying.group.visible = hopping.group.visible = emblem.group.visible = shown;
        trayView.visible(shown);
      },
      // Freezes the drawing's clock (every sway and bob) at its present moment, or lets it run again.
      freeze(held: boolean) {
        frozen = held ? performance.now() / 1000 : undefined;
      },
      // Hides or shows the bees alone, so a picture with them can be set against the same picture without.
      showBees(shown: boolean) {
        flying.group.visible = shown;
      },
      // And the rabbits alone.
      showRabbits(shown: boolean) {
        hopping.group.visible = shown;
      },
      // And the emblem tree alone.
      showEmblem(shown: boolean) {
        emblem.group.visible = shown;
      },
    },
  });
}

let drawn = -1;
let wiggled = false;
let last: number | undefined;
function draw(alpha = 1): void {
  const now = seconds();
  // The spirit floats in real time, between the meadow's ticks; a long gap (a hidden page) never makes it jump.
  spirit.step(last === undefined ? 0 : Math.min(0.1, now - last));
  last = now;
  figure.place(spirit.x, spirit.y, spirit.lift, now);
  // Bees glide between the meadow's ticks; a held meadow draws them where they are.
  flying.place(bees, still === undefined ? alpha : 1, now);
  hopping.place(rabbits, still === undefined ? alpha : 1, now);
  kinds.tick(now);
  weather.update(now);
  const dawn = Math.min(1, Math.max(0, (now - dawnAt) / DAWN_SECONDS));
  const shown = healthBefore + (health.health - healthBefore) * dawn;
  applyMood(stage.scene, forestMood(shown, Math.max(health.dusk, 1 - dawn)));
  emblem.update(shown, now);
  startOver.show(resting());
  trayView.show(tray.tool(performance.now()));
  const wiggling = plants.wiggling(now);
  if (drawn !== meadow.ticks || wiggling || wiggled) {
    stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked);
    plants.update(meadow, now);
    drawn = meadow.ticks;
  }
  wiggled = wiggling;
  renderer.render(stage.scene, stage.camera);
}

function fit(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  stage.resize(window.innerWidth, window.innerHeight);
  reader.resize(window.innerHeight);
  trayView.place(tray.layout(window.innerWidth, window.innerHeight));
  startOver.place(startOverButton(window.innerWidth, window.innerHeight));
  draw();
}

window.addEventListener("resize", fit);
if (still !== undefined) for (let step = 0; step < still; step += 1) tick();
startGameLoop(
  {
    get visibilityState() {
      return document.visibilityState;
    },
    addEventListener: (type, listener) => document.addEventListener(type, listener),
    requestAnimationFrame: (callback) => window.requestAnimationFrame(callback),
    cancelAnimationFrame: (handle) => window.cancelAnimationFrame(handle),
  },
  createClock(still === undefined ? tick : () => {}),
  draw,
);
fit();
reader.sceneChanged(performance.now());
