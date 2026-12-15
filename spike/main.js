// Spike page: ?engine=canvas|pixi|three&animals=N&plants=N&warmup=s&measure=s&dpr=x&aa=0|1
// Runs the simulation at a fixed 20 Hz tick and renders every frame, then publishes frame-time
// statistics on window.__result. Pauses on page hide, as the game will.
import { createSim, createLoop } from './sim.js';
import { buildAtlas } from './atlas.js';
import { canvasRenderer, pixiRenderer, threeRenderer } from './renderers.js';

const q = new URLSearchParams(location.search);
const engine = q.get('engine') || 'canvas';
const animals = +(q.get('animals') || 200);
const plants = +(q.get('plants') || animals);
const warmup = +(q.get('warmup') || 2) * 1000;
const measure = +(q.get('measure') || 10) * 1000;

const canvas = document.getElementById('c');
// ?dpr= renders at that pixel ratio instead of the device's (a render-resolution cap).
const dpr = +(q.get('dpr') || window.devicePixelRatio || 1);
canvas.width = Math.round(innerWidth * dpr);
canvas.height = Math.round(innerHeight * dpr);

const sim = createSim({ animals, plants });
const advance = createLoop(sim);
let draw;
if (engine === 'canvas') {
  // Sprites drawn from an ImageBitmap, as from a loaded PNG sheet.
  const atlas = buildAtlas();
  atlas.image = await createImageBitmap(atlas.canvas);
  draw = canvasRenderer(canvas, atlas, dpr);
}
else if (engine === 'pixi') draw = await pixiRenderer(canvas, buildAtlas(), await import('pixi.js'));
else draw = threeRenderer(canvas, await import('three'), q.get('aa') !== '0');

const frames = [];
const work = [];
let start = 0;
let last = 0;
let paused = false;
document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  if (!paused) {
    last = performance.now();
    requestAnimationFrame(frame);
  }
});

function pct(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}
function summary(list) {
  const s = [...list].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  return { mean: +mean.toFixed(2), p50: +pct(s, 0.5).toFixed(2), p95: +pct(s, 0.95).toFixed(2), p99: +pct(s, 0.99).toFixed(2), max: +s[s.length - 1].toFixed(2) };
}

function frame(now) {
  if (paused) return;
  if (!start) start = now;
  const dt = last ? (now - last) / 1000 : 0;
  last = now;
  const t0 = performance.now();
  const alpha = advance(dt);
  draw(sim, alpha, now / 1000);
  const t1 = performance.now();
  const elapsed = now - start;
  if (elapsed > warmup && elapsed <= warmup + measure) {
    frames.push(dt * 1000);
    work.push(t1 - t0);
  } else if (elapsed > warmup + measure && !window.__result) {
    const fps = frames.length / (measure / 1000);
    window.__result = {
      engine, animals, plants, frames: frames.length,
      fps: +fps.toFixed(1),
      frameMs: summary(frames),
      workMs: summary(work),
      over33: frames.filter((f) => f > 33.4).length,
      canvas: [canvas.width, canvas.height],
    };
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__ready = true;
