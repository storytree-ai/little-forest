import { Mesh, type Object3D, PCFShadowMap, Vector2, Vector3, WebGLRenderer } from "three";

import { CIRCLING, FORAGING, HUNGRY as HUNGRY_BEE, SETTLED } from "@little-forest/animals/bees";

import type { Her } from "@little-forest/animals/rabbits";
import { createAim } from "@little-forest/hands/aim";
import { createEvents, EVENT_BEHIND } from "@little-forest/hands/events";
import { mountEvents } from "@little-forest/hands/events-view";
import { createIdles } from "@little-forest/hands/idles";
import { createPlay } from "@little-forest/hands/play";
import { createSpirit, GIRL_TRIPS } from "@little-forest/hands/spirit";
import { startOverButton, startOverFirst } from "@little-forest/hands/start-over";
import { mountStartOver } from "@little-forest/hands/start-over-view";
import { createTapReader, listenForTaps } from "@little-forest/hands/taps";
import { createTray, trayFirst } from "@little-forest/hands/tray";
import { mountTray } from "@little-forest/hands/tray-view";
import { createWork } from "@little-forest/hands/work";
import { gameArtKinds } from "@little-forest/look-and-sound/art-kinds";
import { buildBees } from "@little-forest/look-and-sound/bees";
import { buildEmblemTree, emblemAt, EMBLEM_FOOTPRINT } from "@little-forest/look-and-sound/emblem-tree";
import { applyMood, forestMood, nightfall, NOON } from "@little-forest/look-and-sound/forest-mood";
import { buildFish } from "@little-forest/look-and-sound/fish";
import { buildFoxes } from "@little-forest/look-and-sound/foxes";
import { buildFrogs } from "@little-forest/look-and-sound/frogs";
import { buildForestSpirit } from "@little-forest/look-and-sound/forest-spirit";
import { createFollow } from "@little-forest/look-and-sound/follow";
import { buildHerons } from "@little-forest/look-and-sound/herons";
import { buildHome } from "@little-forest/look-and-sound/home";
import { buildLilies } from "@little-forest/look-and-sound/lilies";
import { buildMeadowPlants } from "@little-forest/look-and-sound/meadow-plants";
import { gameFlatSources } from "@little-forest/look-and-sound/flattened";
import { AZIMUTH_DEGREES, buildMeadowStage, groundPictures } from "@little-forest/look-and-sound/meadow-stage";
import { buildNightSky } from "@little-forest/look-and-sound/night-sky";
import { buildRabbits } from "@little-forest/look-and-sound/rabbits";
import { buildScenery, floodClears, footprint, type SceneryPiece, washedAt } from "@little-forest/look-and-sound/scenery";
import { createCroaks, createRustles, createSoundscape, createTurns, fetchGameSound, heardAnimals, heardRain, listenForUnlock } from "@little-forest/look-and-sound/sound";
import { buildWeather } from "@little-forest/look-and-sound/weather";
import { createClock, TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { type TimeOfDay, timeOfDay } from "@little-forest/meadow/day";
import { type Area, type Footprint, FOREST_SIZE } from "@little-forest/meadow/meadow";

import { aroundHer } from "./around-her.ts";
import { crowdForest, readCrowd } from "./crowd.ts";
import { createForest } from "./forest.ts";
import { createFoxEvent, type FoxEvent } from "./fox-event.ts";
import { createFrameStats } from "./frame-stats.ts";
import { startGameLoop } from "./game-loop.ts";
import { surroundHer } from "./her-work.ts";
import { wantsGirl } from "./girl-switch.ts";
import { createHome, HOUSE, type HomeEvent } from "./home-event.ts";
import { jointedCrowd, readJoints } from "./jointed-crowd.ts";
import { createLoading } from "./loading.ts";
import { createOpening, type Opening } from "./opening.ts";
import { mountPerfOverlay, perfLines, wantsPerf } from "./perf-overlay.ts";
import { openTitle } from "./title.ts";
import { guardPage } from "./toddler-page.ts";
import { createFirstTrust, type TrustEvent } from "./trust-event.ts";

guardPage(window);

// Every file the first view waits for, all asked for at once and before anything else, so they are on their way while the
// forest is made; each is tried again until it arrives (loading.ts).
const loading = window.littleForestLoading ?? createLoading();
const { load } = loading;
// The title she plays from (title.ts), or none in a held meadow or a crowd.
const title = window.littleForestTitle ?? openTitle(loading);
const arriving = Promise.all([
  groundPictures(load),
  gameFlatSources(load),
  gameArtKinds(load),
  // The girl Mick locked, for a parent who asks to see her (girl-switch.ts).
  WITH_GIRL && wantsGirl(new URLSearchParams(location.search)) ? import("@little-forest/look-and-sound/locked-girl").then(async ({ buildLockedGirl, gameGirl }) => ({ buildLockedGirl, files: await gameGirl(load) })) : undefined,
]);

// A fixed meadow for a picture to be checked against (?seed=7&ticks=600 runs 600 ticks and holds the meadow still
// there, though the spirit still runs where she taps; &plants=0 leaves the tufts, flowers, animals, scenery,
// spirit and tray out, to see the ground's own colours; &land=dry leaves out rain's water,
// for a drought that can empty it; &map=48 is the one-screen meadow whose view never moves, for a check of what is on it
// rather than of walking the bigger map, ADR-0040 D5; &foxes=0 leaves the foxes out). Otherwise a meadow that lives, from a fresh seed each time the game opens, so each
// new forest opens on its own natural heights (ADR-0039). A held meadow can be moved on by a picture check through
// window.littleForest.advance(ticks). A held meadow opens green, as if her opening were long past, but with &opening, which opens it
// as the game does: all desert, and the opening's cutscene (opening.ts) first, its clock held till the check runs it.
// What she gets up to left alone beyond where she stands, strolling and chasing (her-work.ts), is there only with &opening or &work.
// She grows her home and goes back to it (home-event.ts) in a held meadow only with &opening or &home, and the first rabbit to trust her (trust-event.ts)
// is an event there only with &opening or &trust, so that no check of something else is taken away to them.
const query = new URLSearchParams(location.search);
const seed = query.has("seed") ? Number(query.get("seed")) : Math.floor(Math.random() * 2 ** 31);
const still = query.has("ticks") ? Number(query.get("ticks")) : undefined;
const landWater = query.get("land") !== "dry";
const mapSize = query.has("map") ? Number(query.get("map")) : FOREST_SIZE;

// For the performance harness and a parent's reading (never her play): ?crowd=50:300 fills the meadow with that many
// animals and plants at once, ?perf shows the frame rate in a corner, and ?girl draws the girl Mick locked (girl-switch.ts).
const crowd = readCrowd(query);
const opens = crowd === undefined && (still === undefined || query.has("opening"));
const goesHome = opens || query.has("home");
const meetsRabbits = opens || query.has("trust");
const works = opens || query.has("work");
const perf = wantsPerf(query);
// ?house stands her whole house by the crowd, she asleep in it once it is night, and ?house=near looks at it from as near as an event does.
const housed = crowd !== undefined && query.has("house");
const housedNear = housed && query.get("house") === "near";
// The foxes: none if ?foxes=0; for a crowd, that many families stand by it; and ?swamp gives it a swamp's lilies, frogs, fish and heron.

// The meadow, the bees and rabbits that come to it by themselves, and its health, read each tick.
// The rabbits run from her or come to her (ADR-0047 D4), but take no notice of her while an event has her, unless it is theirs.
const her = (): Her | undefined => (events.locked && !(scene !== undefined && "idling" in scene) ? undefined : { x: spirit.x, y: spirit.y, works: work.doing !== "stays", plays: work.playmate });
const forest = crowd === undefined ? createForest(seed, { size: mapSize, landWater, desert: opens, foxes: query.get("foxes") !== "0", audience: () => !events.locked && !resting(), her }) : crowdForest(seed, crowd, Number(query.get("foxes") ?? 0), query.has("swamp"), her);
const { meadow, bees, rabbits, foxes, frogs, fish, herons, health } = forest;
// Each tick's time is counted toward the frame's main-thread work, for the ?perf reading.
let ticked = 0;
let tickMs = 0;
const tick = (): void => {
  const start = performance.now();
  forest.tick();
  tickMs += performance.now() - start;
  ticked += 1;
};
const [pictures, flatSources, art, girl] = await arriving;
const stage = buildMeadowStage(pictures);
// Everything stands on the land as it lies, at its height under (x, y) in meadow cells.
const half = meadow.size / 2;
const ground = (x: number, y: number): number => meadow.heightAt(x, y);
// But the animals cross the river on its stones, over the water (river.ts), which stand a little out of it.
const STONES_UNDER = 0.12;
const onStones = (x: number, y: number): number => {
  const river = meadow.river;
  if (river?.crossing(x, y) !== true || !river.within(x, y)) return ground(x, y);
  return Math.max(ground(x, y), river.surface(river.near(x, y).at, meadow.riverLevel) + 0.04);
};
// ?crowd&joints=8 gives the crowd's rabbits that many moving parts, each posed every frame, to measure what they cost.
const joints = readJoints(query);
const jointed = joints > 0 ? jointedCrowd(art, joints) : undefined;
const kinds = jointed?.kinds ?? art;
const ramp = stage.ramp;
// What she plants, a flower, a shrub or a sapling at random, drawn from the art factory's assets as it grows.
const plants = buildMeadowPlants(meadow, kinds, ramp);
const bare = query.get("plants") === "0";
if (!bare) stage.scene.add(plants.group);
const spirit = createSpirit(half, half, girl === undefined ? undefined : GIRL_TRIPS);
// The camera goes with it (ADR-0040 D5), and the forest lives round where the camera looks.
const follow = createFollow(meadow.size);
const figure = girl === undefined ? buildForestSpirit(kinds, ramp, meadow.size, ground) : girl.buildLockedGirl(girl.files, meadow.size, ground);
if (!bare) stage.scene.add(figure.group);
// The still scenery, the bought kit's pieces flattened to pictures: pine groves, rocks, logs, ferns and bushes round
// the glade, set out once, so a start-over keeps it, and further off from the forest's own seed as she comes to it.
// Nothing at the forest's edge reads as a gateway (ADR-0036 D3).
const scenery = buildScenery(flatSources, meadow.size, forest.seed, meadow.river);
const emblemStands = emblemAt(meadow.size);
// The land living round her as the stage last drew it. As it moves on with her, the ground, the scenery and all else are
// drawn over it instead, and what she plants and makes keeps clear of the footprints there and the emblem tree's, and the
// rabbits go round them.
let over: Area | undefined;
const standScenery = (): void =>
  scenery.stand((x, z) => {
    const [px, py] = [x + half, z + half];
    const river = meadow.river;
    return river?.within(px, py) === true ? Math.max(ground(px, py), river.surface(py, 0.5) - STONES_UNDER) : ground(px, py);
  });
// Its leaves dry as the ground under each piece goes to desert, and green again as that comes back.
const dryScenery = (): void => scenery.dry((x, z) => meadow.desert[Math.floor(z + half) * meadow.size + Math.floor(x + half)] ?? 0);
// Its ferns and bushes slump in a flood, and once it has cleared them nothing of them is left to go round, shelter by or grow
// clear of (ADR-0046 D5). How many of those here have gone, as last looked at.
const washed = (x: number, y: number): number => meadow.washed[Math.floor(y) * meadow.size + Math.floor(x)] ?? 0;
let pieces: SceneryPiece[] = [];
// Her home, which she grows by where she started (home-event.ts).
const home = createHome(
  meadow,
  spirit,
  () => play.called,
  (x, y) => {
    follow.jump(x, y);
    over = undefined;
  },
);
const homeStands = buildHome(meadow.size);
let cleared = 0;
// The ground kept clear for her home, as the meadow was last told of it.
let keptClear = home.clear;
const tellStill = (): void => meadow.standStill([...pieces.filter(({ kind, x, y }) => !(floodClears(kind) && washedAt(washed, x, y) >= 1)).map(footprint), { ...emblemStands, radius: EMBLEM_FOOTPRINT, shelter: true }, ...(keptClear = home.clear)]);
const standStill = (): void => {
  tellStill();
  // Its spot is settled before anything grows there, clear of all that stands; and then nothing does.
  if (!(goesHome || housed) || home.at !== undefined) return;
  home.settle();
  tellStill();
};
const floodScenery = (): void => {
  const gone = scenery.flood(washed);
  if (gone === cleared) return;
  cleared = gone;
  standStill();
};
// The ticks the ground and the plants were last drawn at; and the land as the ground was last shaped to it: shaped again, and
// all that stands on it set on it again, when it changes.
let drawn = -1;
let grown = -1;
let shaped = -1;
// It takes three frames, so none is held up and the camera goes smoothly on: the scenery, then the ground, then the plants;
// each reaches far enough past what she sees that none is missed meanwhile. A forest just opened has them all at once.
let behind = 0;
function setOut(): void {
  if (over === meadow.live) {
    behind = Math.max(0, behind - 1);
    return;
  }
  behind = over === undefined ? 0 : 2;
  over = meadow.live;
  pieces = scenery.over(over);
  cleared = scenery.flood(washed);
  standStill();
  standScenery();
  dryScenery();
  shaped = drawn = grown = -1;
}
const flying = buildBees(kinds, ramp, meadow.size, bees.most, ground);
const hopping = buildRabbits(kinds, ramp, meadow.size, rabbits.most, onStones);
const prowling = buildFoxes(kinds, ramp, meadow.size, onStones);
// The water's own: its lilies on it as it stands, or on the ground it has left, the frogs on them, the fish, and the heron come for both.
const wet = (x: number, y: number): boolean => meadow.open[Math.floor(y) * meadow.size + Math.floor(x)] === 1;
const surface = (x: number, y: number): number => {
  const cell = Math.floor(y) * meadow.size + Math.floor(x);
  return wet(x, y) ? meadow.height[cell]! + meadow.depth[cell]! : ground(x, y);
};
const floating = buildLilies(kinds, ramp, meadow.size, surface);
const leaping = buildFrogs(kinds, ramp, meadow.size, surface, wet);
const swimming = buildFish(kinds, ramp, meadow.size, surface);
const wading = buildHerons(kinds, ramp, meadow.size, ground, surface);
// The emblem tree a parent can point at: full and bright while the forest is balanced, drooping and dropping its
// leaves as it wobbles; and the light over everything, by the time of day, muted as it wobbles, ashen once the meadow has collapsed.
const emblem = buildEmblemTree(meadow.size, kinds, ramp);
if (!bare) stage.scene.add(scenery.group, hopping.group, prowling.group, floating.group, leaping.group, swimming.group, wading.group, flying.group, emblem.group, homeStands.group);
// The rain lands on the land, or on the water where it stands.
const weather = buildWeather(kinds, (x, z) => {
  const cell = Math.floor(z + half) * meadow.size + Math.floor(x + half);
  return ground(x + half, z + half) + (meadow.open[cell] === 1 ? meadow.depth[cell]! : 0);
});
const nightSky = buildNightSky();
stage.scene.add(weather.group, nightSky.group);
// The forest is lit by its own time of day; but a held one, for the picture checks, is lit as at noon unless they ask for
// another time, so two pictures minutes apart differ only in what the meadow did.
let litAt: TimeOfDay | undefined = still === undefined ? undefined : NOON;
// Lights it as at this many seconds after the morning began, or by its own time again, given none.
const lightAt = (seconds?: number): void => {
  litAt = seconds === undefined ? undefined : timeOfDay(Math.round(seconds * TICK_HZ));
};
// On a weak tablet GPU the pixels drawn cost more than the things in the scene, so draw at pixel ratio 1 without MSAA.
const renderer = new WebGLRenderer({ antialias: false });
renderer.setPixelRatio(1);
// One sun casting soft shadows: from the scenery's own shapes, and from everything live.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const shadowed = (group: Object3D, cast = true): void =>
  group.traverse((child) => {
    if (child instanceof Mesh) {
      child.castShadow = cast;
      child.receiveShadow = true;
    }
  });
for (const group of [hopping.group, prowling.group, floating.group, leaping.group, wading.group, flying.group, emblem.group, plants.growing]) shadowed(group);
// The fish are in the water, and cast none on it.
shadowed(swimming.group, false);
// The spirit is a flat shadow of a little girl, lying square to the camera: a shadow casts none, its soft spot under it.
shadowed(figure.group, false);
shadowed(plants.tufts, false);
// The soft spots under the animals and the spirit, and the hungry cubs' thought, are drawn marks, not things
// in the sun.
for (const mark of [flying.shadows, hopping.shadows, figure.shadow, prowling.shadows, prowling.bowls, prowling.ring]) mark.castShadow = mark.receiveShadow = false;
document.body.append(renderer.domElement);

// The sound: one AudioContext, made on the release of her first tap, the title's (a touch's press does not count), suspended with
// the meadow while the page is hidden. Each animal is heard from its side of the screen while it is in view.
const sound = createSoundscape(() => new AudioContext(), fetchGameSound);
const viewed = new Vector3();
const view = (x: number, y: number): { x: number; y: number } => {
  viewed.set(x - half, 0.3 + ground(x, y), y - half).project(stage.camera);
  return { x: viewed.x, y: viewed.y };
};
// A bee buzzes fullest at the flowers, more softly on its way in or out, faintly when hungry or round her, and settled on her not at all.
const buzz = (bee: number): number => (bees.state[bee] === FORAGING ? 1 : bees.state[bee] === HUNGRY_BEE || bees.state[bee] === CIRCLING ? 0.35 : bees.state[bee] === SETTLED ? 0 : 0.6);
// The animals' sounds take turns, with a long quiet after each.
const turns = createTurns();
// A rabbit running through grass rustles, softly.
const rustles = createRustles();
// A frog croaks faintly as its throat puffs.
const croaks = createCroaks();
let heardTick = -1;

// Her hands: a tap, read forgivingly, on the weather's picture in the top-left corner holds rain, then sun, then lets
// natural weather come and go over the whole map (ADR-0051 D9); anywhere else she notices it at once and walks there in her own time (ADR-0051 D2), and where she
// then stays a while she dances and greens (ADR-0046 D4, ADR-0055). A tap on a plant does just the same (ADR-0057 D4).
// Real time, unless a picture check has frozen it so two pictures of a held meadow differ only in what it changed.
let frozen: number | undefined = still !== undefined && opens ? 0 : undefined;
const seconds = (): number => frozen ?? performance.now() / 1000;
const aim = createAim(stage.camera, meadow);
const around = aroundHer(forest);
const play = createPlay(
  meadow,
  spirit,
  // The next tick draws her green; a held meadow has none, so it is drawn at once.
  () => {
    if (still !== undefined) drawn = grown = -1;
  },
  (x, y) => around.water(x, y) !== undefined,
);
// What she does left alone (ADR-0047 D2), and where her hand is, for a butterfly to come to, and her hair, for a bee.
const idles = createIdles(around);
const hand = new Vector3();
const hair = new Vector3();
// And where she takes herself, left alone: strolling to where the ground wants her, and chasing rabbits in play (ADR-0051 D1).
const work = createWork(spirit, surroundHer(forest, () => idles.guest !== undefined));
// Which side of her on the screen a tap she is noticing was.
const across = (AZIMUTH_DEGREES * Math.PI) / 180;
const noticed = (): { through: number; side: 1 | -1 } | undefined => {
  const at = play.noticed;
  return at === undefined ? undefined : { through: at.through, side: (at.x - spirit.x) * Math.cos(across) - (at.y - spirit.y) * Math.sin(across) < 0 ? -1 : 1 };
};
// The first rabbit to trust her (trust-event.ts).
const firstTrust = createFirstTrust(meadow, rabbits, spirit, () => idles.now);
const tray = createTray();
const trayView = mountTray(document.body);
let controls = !bare;
trayView.visible(controls);
// Once the meadow has collapsed and dusk has fallen it rests, and a seed in a hand shows: a tap on it starts over.
const startOver = mountStartOver(document.body);
const resting = (): boolean => health.collapsed && health.dusk >= 1;
// After starting over, dawn comes up over a few seconds, the tree leafing out again, rather than all at once.
const DAWN_SECONDS = 2.5;
let dawnAt = -Infinity;
let healthBefore = 1;
function restart(): void {
  events.stop();
  healthBefore = health.health;
  forest.restart();
  scenery.reseed(forest.seed, meadow.river);
  // The home was that forest's: in this one she grows another.
  home.startOver();
  firstTrust.startOver();
  spirit.stand(half, half);
  play.startOver();
  work.startOver();
  follow.jump(half, half);
  toOpen = opens;
  over = undefined;
  dawnAt = seconds();
  drawn = grown = -1;
  reader.sceneChanged(performance.now());
}
// Whether this forest has its opening still to play (opening.ts): once, before anything else in it.
let toOpen = opens;
// The moments that take her walking from her for a while (ADR-0047 D3): a forest's opening, the first rabbit to trust her, the first fox, and her growing her home, going home each night, and going in as it is tapped. None of her taps in one is kept, nor one
// begun in it.
const eventsView = mountEvents(document.body);
// How much nearer the camera comes to what an event shows.
const EVENT_NEARER = 0.6;
const nearer = (): number => 1 + EVENT_NEARER * (housedNear ? 1 : events.nearer);
// The one that has her now.
let scene: Opening | FoxEvent | HomeEvent | TrustEvent | undefined;
// Where the camera looked as she touched the screen: her tap is meant for what was under her finger then.
let touched = { x: half, y: half };
const aimed = (x: number, y: number) => aim(x, y, window.innerWidth, window.innerHeight, { x: follow.x - touched.x, y: follow.y - touched.y });
const hers = startOverFirst(
  resting,
  () => startOverButton(window.innerWidth, window.innerHeight),
  restart,
  trayFirst(
    tray,
    () => play.switchWeather(),
    (x, y) => {
      const target = aimed(x, y);
      if (target === undefined) return;
      // On her home, she comes over and goes in.
      if (home.touched(target.x, target.y)) return play.tap(home.tapped());
      home.forget();
      play.tap(target);
    },
  ),
);
const reader = createTapReader(
  (x, y, time) => {
    if (!events.tap(aimed(x, y))) hers(x, y, time);
  },
  window.innerHeight,
  () => (touched = { x: follow.x, y: follow.y }),
);
const events = createEvents(
  () => {
    spirit.stand(spirit.x, spirit.y);
    play.pause();
    home.forget();
  },
  () => {
    scene = undefined;
    // Wherever it had her running to, she is there now.
    spirit.stand(spirit.x, spirit.y);
    reader.sceneChanged(performance.now());
  },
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
      foxes,
      frogs,
      fish,
      herons,
      events,
      home,
      nearer,
      // What she is doing in an event; and where on the screen, in pixels, a place in the meadow shows.
      moment: () => (scene !== undefined && "moment" in scene ? scene.moment : undefined),
      onScreen(x: number, y: number) {
        const at = view(x, y);
        return { x: ((at.x + 1) / 2) * window.innerWidth, y: ((1 - at.y) / 2) * window.innerHeight };
      },
      health,
      restart,
      spirit,
      follow,
      tray,
      play,
      idles,
      work,
      hand,
      sound,
      lightAt,
      advance(ticks: number) {
        for (let step = 0; step < ticks; step += 1) tick();
      },
      // Runs the game on by this many seconds as she plays it, its ticks and its frames together, `fps` of them a second, with
      // the drawing's clock held by it: the same run every time.
      run(length: number, fps = 30) {
        frozen ??= performance.now() / 1000;
        for (let frame = 0; frame < Math.round(length * fps); frame += 1) {
          frozen += 1 / fps;
          played += TICK_HZ / fps;
          for (; played >= 1; played -= 1) tick();
          drawnAlpha = played;
          draw();
        }
      },
      // Hides or shows the tufts, flowers, animals, scenery, emblem tree, spirit and tray, to see the ground's own colours.
      showPlants(shown: boolean) {
        plants.group.visible = figure.group.visible = scenery.group.visible = flying.group.visible = hopping.group.visible = prowling.group.visible = floating.group.visible = leaping.group.visible = swimming.group.visible = wading.group.visible = emblem.group.visible = shown;
        controls = shown;
      },
      // Freezes the drawing's clock (every sway and bob) at its present moment, or lets it run again.
      freeze(held: boolean) {
        frozen = held ? performance.now() / 1000 : undefined;
      },
      // Hides or shows the bees alone, so a picture with them can be set against the same picture without.
      showBees(shown: boolean) {
        flying.group.visible = shown;
      },
      // And the rabbits alone: their burrows, dug into the ground, stay.
      showRabbits(shown: boolean) {
        for (const mesh of hopping.group.children) if (mesh !== hopping.burrows) mesh.visible = shown;
      },
      // And the plants alone.
      showFlowers(shown: boolean) {
        plants.growing.visible = shown;
      },
      // Paints every ground cell as grass at this biomass (or as the meadow holds it again, given none): the ground's
      // own lushest and barest pictures, for a picture check to read each cell's greening between.
      paintAll(biomass?: number) {
        everywhere = biomass === undefined ? undefined : new Float32Array(meadow.grass.length).fill(biomass);
        drawn = -1;
      },
      // How many of each the drawing holds, to set against the meadow's own counts.
      drawn() {
        return {
          bees: flying.flying.count + flying.hungry.count + flying.butterflies.count + flying.hungryButterflies.count,
          rabbits: hopping.grazing.count + hopping.hungry.count + hopping.going.count,
          flowers: plants.count(),
        };
      },
      // And the emblem tree alone.
      showEmblem(shown: boolean) {
        emblem.group.visible = shown;
      },
    },
  });
}

let wiggled = false;
// Part of a tick a held forest has been run on by, and how far between its ticks it is drawn.
let played = 0;
let drawnAlpha = 1;
let everywhere: Float32Array | undefined;
let last: number | undefined;
// On a coarse-pointer device (her tablet) the drawing is capped at 30 fps, for its battery and warmth. A ?perf page
// measures what the device can hold, so it draws uncapped (a frame capped to 33.3 ms reads either side of the 33.4 ms
// budget by the screen's jitter alone). ?fps=N sets a cap, ?fps=0 none.
const cap = query.has("fps") ? Number(query.get("fps")) || undefined : !perf && matchMedia("(pointer: coarse)").matches ? 30 : undefined;
// The ?perf reading: each frame drawn, the time since the last, and its work (the meadow's ticks and the drawing).
const stats = createFrameStats();
const overlay = perf ? mountPerfOverlay(document.body) : undefined;
// Frame times are read from each animation frame's own timestamp, steady with the screen's refresh, so a capped frame
// on time reads as on time.
let frameAt: number | undefined;
let shownAt = 0;
function measured(alpha: number, time: number): void {
  const start = performance.now();
  // Counted over the whole frame, which takes more than one pass.
  renderer.info.autoReset = false;
  renderer.info.reset();
  draw(alpha);
  const end = performance.now();
  if (frameAt !== undefined) stats.record(time - frameAt, tickMs + end - start, ticked);
  frameAt = time;
  tickMs = 0;
  ticked = 0;
  if (overlay !== undefined && end - shownAt > 500) {
    shownAt = end;
    const size = renderer.getDrawingBufferSize(new Vector2());
    overlay.show(perfLines(stats.reading(), { animals: bees.count + rabbits.count + foxes.foxes.reduce((sum, fox) => sum + 1 + fox.cubs.length, 0), plants: meadow.flowerCount }, { cap, pixels: [size.x, size.y] }));
  }
}
if (perf) {
  Object.assign(window, {
    littleForestPerf: {
      reading: () => stats.reading(),
      reset() {
        stats.reset();
        frameAt = undefined;
      },
      counts: () => ({ bees: bees.count, rabbits: rabbits.count, plants: meadow.flowerCount, ticks: meadow.ticks }),
      at: () => ({ x: follow.x, y: follow.y }),
      // What the last frame drew, the sun's shadow in it; and where on the screen her home stands, from -1 to 1 each way, if it is drawn.
      drew: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
      home: () => (home.at !== undefined && homeStands.group.visible ? view(home.at.x, home.at.y) : undefined),
      lightAt,
      cap,
    },
  });
}
// A hidden page's gap is not a slow frame.
document.addEventListener("visibilitychange", () => (frameAt = undefined));

// The burrows on the land living round her.
function burrowsNear(): Footprint[] {
  const { minX, minY, maxX, maxY } = meadow.live;
  return meadow.burrows.filter(({ x, y }) => x >= minX && y >= minY && x < maxX && y < maxY);
}

function draw(alpha = 1): void {
  const now = seconds();
  // The spirit runs in real time, between the meadow's ticks; a long gap (a hidden page) never makes it jump.
  const passed = last === undefined ? 0 : Math.min(0.1, now - last);
  last = now;
  if (toOpen) {
    toOpen = false;
    const opening = createOpening(meadow, spirit);
    events.begin((scene = opening));
    // After it she stands in the green she has made, and dances no more till she has walked.
    play.startOver();
    const { x, y } = opening.look();
    follow.jump(x, y);
  } else if (foxes.scene !== undefined && !events.locked) events.begin((scene = createFoxEvent(foxes, rabbits, spirit)));
  else if (!events.locked && !health.collapsed) {
    const due = (goesHome && over !== undefined ? home.due() : undefined) ?? (meetsRabbits ? firstTrust.due() : undefined);
    if (due !== undefined) events.begin((scene = due));
  }
  events.step(passed);
  spirit.step(passed);
  if (!events.locked) play.step(passed);
  if (works) work.step(passed, !events.locked && !play.called && !health.collapsed);
  idles.step(passed, !events.locked && !spirit.travelling && !play.called && spirit.dance === undefined, spirit.x, spirit.y, spirit.dance !== undefined && !play.called);
  const { x: lookX, y: lookY } = events.look ?? (housedNear ? home.at : undefined) ?? spirit;
  follow.step(passed, lookX, lookY, events.locked ? EVENT_BEHIND : undefined);
  eventsView.show(events.shown);
  eventsView.dim(home.dim);
  trayView.visible(controls && !events.shown);
  meadow.follow(follow.x, follow.y);
  // Up and down the long slope with her, not over every hill.
  const slope = meadow.slopeAt(follow.y);
  stage.look(follow.x - half, follow.y - half, nearer(), slope);
  stage.run(now);
  stage.footGreen.step(passed, spirit.travelling ? { x: spirit.x - half, z: spirit.y - half } : undefined);
  setOut();
  if (keptClear !== home.clear) standStill();
  figure.before(homeStands.covers(spirit.x, spirit.y));
  const acts = scene !== undefined && "moment" in scene ? scene : undefined;
  const idling = scene !== undefined && "idling" in scene ? scene.idling : idles.now;
  figure.place(spirit.x, spirit.y, now, spirit.travelling, acts?.moment ?? spirit.dance, acts?.moment === undefined ? spirit.dancing : acts.through, idling, { noticed: noticed(), chasing: work.doing === "chases" || work.doing === "shoos" });
  // Bees glide between the meadow's ticks; a held meadow draws them where they are.
  flying.place(bees, still === undefined ? alpha : drawnAlpha, now, idles.guest, figure.hand(hand), figure.hair(hair));
  hopping.place(rabbits, still === undefined ? alpha : drawnAlpha, now, burrowsNear(), meadow.burrows);
  prowling.place(foxes, still === undefined ? alpha : drawnAlpha, now);
  floating.place(meadow.lilies, meadow.live, now);
  leaping.place(frogs.frogs, still === undefined ? alpha : drawnAlpha, now);
  swimming.place(fish.fish, still === undefined ? alpha : drawnAlpha, now);
  wading.place(herons.heron, still === undefined ? alpha : drawnAlpha, now);
  jointed?.pose(now);
  kinds.tick(now);
  const time = litAt ?? meadow.time;
  const looking = { x: follow.x - half, y: slope, z: follow.y - half };
  weather.update(now, meadow.weather === "rain", looking, nightfall(time));
  // The sun just out after rain, and its light, would hang over what an event shows.
  weather.sun.scale.multiplyScalar(1 - events.cue);
  const dawn = Math.min(1, Math.max(0, (now - dawnAt) / DAWN_SECONDS));
  const shown = healthBefore + (health.health - healthBefore) * dawn;
  const hush = Math.max(health.dusk, 1 - dawn);
  applyMood(stage.scene, forestMood(shown, hush, weather.overcast, time, weather.sunshine * (1 - events.cue)));
  nightSky.update(now, time, shown, weather.overcast, looking, nearer(), events.cue);
  const inside = housed ? nightfall(time) : home.inside;
  homeStands.update(home.at === undefined ? undefined : { ...home.at, floor: ground(home.at.x, home.at.y), grown: housed ? HOUSE : home.grown, open: home.open, lit: Math.max(nightfall(time), inside), inside, covered: home.covered, leaf: home.leaf }, now);
  emblem.update(shown, now);
  // The sound comes only from what is in the forest: the animals in view, one at a time, and the rain while it rains.
  sound.hear({
    rain: heardRain(meadow.weather === "rain"),
    bees: turns.hum(heardAnimals(bees.count, bees.x, bees.y, view, buzz), meadow.ticks * TICK_SECONDS),
  });
  if (heardTick !== meadow.ticks) {
    heardTick = meadow.ticks;
    const heardAt = meadow.ticks * TICK_SECONDS;
    const moved = (rabbit: number): number => Math.hypot(rabbits.x[rabbit]! - rabbits.lastX[rabbit]!, rabbits.y[rabbit]! - rabbits.lastY[rabbit]!);
    const grass = (rabbit: number): number => meadow.grass[Math.floor(rabbits.y[rabbit]!) * meadow.size + Math.floor(rabbits.x[rabbit]!)] ?? 0;
    for (const rabbit of rustles(rabbits.count, rabbits.id, moved, grass, heardAt)) {
      const at = view(rabbits.x[rabbit]!, rabbits.y[rabbit]!);
      if (Math.abs(at.x) >= 1.1 || Math.abs(at.y) >= 1.1 || !turns.free("rustle", heardAt)) continue;
      turns.took("rustle", heardAt);
      sound.rustle(at.x);
    }
    const croak = croaks(frogs.frogs, view, heardAt, turns.free("croak", heardAt));
    if (croak !== undefined) {
      turns.took("croak", heardAt);
      sound.croak(croak);
    }
  }
  startOver.show(resting() && !events.shown);
  trayView.show(meadow.weather, meadow.weatherHeld);
  if (behind < 2) stage.over(meadow);
  if (behind < 2 && shaped !== meadow.landChanges) {
    shaped = meadow.landChanges;
    stage.shapeLand(meadow);
    standScenery();
    emblem.group.position.y = ground(emblemStands.x, emblemStands.y);
  }
  const wiggling = plants.wiggling(now);
  const again = wiggling || wiggled;
  if (behind < 2 && drawn !== meadow.ticks) {
    if (everywhere === undefined) stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked, meadow.ground, meadow.desert, meadow.dry, meadow.ticks * TICK_SECONDS, meadow.wetEarth);
    else stage.paintGrass(everywhere);
    dryScenery();
    floodScenery();
    stage.paintWater(meadow);
    drawn = meadow.ticks;
  }
  if (behind === 0 && (grown !== meadow.ticks || again)) {
    plants.update(meadow, now);
    grown = meadow.ticks;
  }
  wiggled = wiggling;
  renderer.render(stage.scene, stage.camera);
}

// Whether the forest runs: not until she has played it from the title.
let running = false;
function fit(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  stage.resize(window.innerWidth, window.innerHeight);
  reader.resize(window.innerHeight);
  trayView.place(tray.layout(window.innerWidth, window.innerHeight));
  startOver.place(startOverButton(window.innerWidth, window.innerHeight));
  // Behind the title it is drawn, so it is there at once when she plays, but no time passes in it.
  if (!running) last = undefined;
  draw();
}

window.addEventListener("resize", fit);
if (still !== undefined) for (let step = 0; step < still; step += 1) tick();
function run(): void {
  running = true;
  listenForUnlock(window, sound);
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
    measured,
    (hidden) => sound.hidden(hidden),
    { fps: cap },
  );
  reader.sceneChanged(performance.now());
}
fit();
if (title === undefined) run();
else
  title.ready(() => {
    sound.unlock();
    run();
  });
