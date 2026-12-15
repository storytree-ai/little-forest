import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim, createLoop, TICK_HZ, WORLD } from './sim.js';

test('the loop steps at the fixed tick rate whatever the frame rate', () => {
  for (const fps of [30, 60, 90]) {
    const sim = createSim({ animals: 10, plants: 10 });
    let steps = 0;
    const step = sim.step;
    sim.step = () => {
      steps++;
      step();
    };
    const advance = createLoop(sim);
    for (let f = 0; f < fps * 2; f++) advance(1 / fps);
    assert.ok(Math.abs(steps - TICK_HZ * 2) <= 1, `${fps} fps gave ${steps} steps`);
  }
});

test('a long stall is capped, not caught up', () => {
  const sim = createSim({ animals: 10, plants: 10 });
  let steps = 0;
  const step = sim.step;
  sim.step = () => {
    steps++;
    step();
  };
  createLoop(sim)(30);
  assert.ok(steps <= Math.ceil(0.25 * TICK_HZ), `a 30 s stall ran ${steps} steps`);
});

test('the same seed gives the same forest, and it stays in bounds', () => {
  const a = createSim({ animals: 60, plants: 60, seed: 3 });
  const b = createSim({ animals: 60, plants: 60, seed: 3 });
  for (let t = 0; t < 600; t++) {
    a.step();
    b.step();
  }
  assert.deepEqual(a.x, b.x);
  assert.deepEqual(a.grass, b.grass);
  for (let i = 0; i < a.n; i++) assert.ok(a.x[i] >= 0 && a.x[i] < WORLD && a.y[i] >= 0 && a.y[i] < WORLD);
  for (const g of a.grass) assert.ok(g >= 0 && g <= 1.01);
});
