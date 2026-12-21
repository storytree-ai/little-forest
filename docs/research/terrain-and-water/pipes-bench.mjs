// The research pass's measure (research record in storytree's library, increment_0946d44cbd04): the virtual-pipes
// shallow water of Mei, Decaudin & Hu (2007), the model Timberborn's water is built on, on the meadow's 48 x 48 cells,
// in plain JS on the CPU. A light rain and a heavy one each fall for 20 s, then stop, and it settles for 60 s; it says the time each step takes and
// whether the water ended in the low ground. Not part of the game or its tests: run it with `node pipes-bench.mjs`.
const N = 48, cells = N * N, g = 9.81, dt = 0.03, friction = 0.98, evaporate = 0.002, gone = 0.0001; // gone must stay under one step's rain, or rain is wiped as it falls
const ground = new Float32Array(cells), depth = new Float32Array(cells);
const [fL, fR, fT, fB] = [0, 1, 2, 3].map(() => new Float32Array(cells));
// The game's own fixed heights today (packages/meadow/src/water.ts heightAt, without the stream's valley), from the middle.
for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
  const [u, v] = [x + 0.5 - N / 2, y + 0.5 - N / 2];
  ground[y * N + x] = 0.5 + 0.2 * Math.sin(u * 0.43 + 0.6) * Math.sin(v * 0.39 + 1.9) + 0.12 * Math.sin((u + v) * 0.21 + 2.4) + 0.07 * Math.sin((u - v) * 0.57 + 0.3);
}
function step(rain) {
  const k = g * dt;
  for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
    const i = y * N + x;
    depth[i] += rain * dt;
    const h = ground[i] + depth[i];
    fL[i] = x > 0 ? Math.max(0, friction * fL[i] + k * (h - ground[i - 1] - depth[i - 1])) : 0;
    fR[i] = x < N - 1 ? Math.max(0, friction * fR[i] + k * (h - ground[i + 1] - depth[i + 1])) : 0;
    fT[i] = y > 0 ? Math.max(0, friction * fT[i] + k * (h - ground[i - N] - depth[i - N])) : 0;
    fB[i] = y < N - 1 ? Math.max(0, friction * fB[i] + k * (h - ground[i + N] - depth[i + N])) : 0;
    const out = (fL[i] + fR[i] + fT[i] + fB[i]) * dt;
    if (out > depth[i]) { const s = depth[i] / out; fL[i] *= s; fR[i] *= s; fT[i] *= s; fB[i] *= s; }
  }
  for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
    const i = y * N + x;
    const inflow = (x > 0 ? fR[i - 1] : 0) + (x < N - 1 ? fL[i + 1] : 0) + (y > 0 ? fB[i - N] : 0) + (y < N - 1 ? fT[i + N] : 0);
    const d = (depth[i] + dt * (inflow - (fL[i] + fR[i] + fT[i] + fB[i]))) * (1 - evaporate * dt);
    depth[i] = d < gone ? 0 : d;
  }
}
const steps = (seconds) => Math.round(seconds / dt);
// Light rain (a spell's worth, 0.04 deep over the land) should pool in the hollows; heavy rain (0.2) should flood.
for (const [name, rain] of [["light rain", 0.002], ["heavy rain", 0.01]]) {
  depth.fill(0); for (const f of [fL, fR, fT, fB]) f.fill(0);
  const started = performance.now();
  for (let s = 0; s < steps(20); s += 1) step(rain);
  for (let s = 0; s < steps(60); s += 1) step(0);
  const each = (performance.now() - started) / steps(80);
  const wet = [...depth.keys()].filter((i) => depth[i] > 0.02);
  const lowGround = [...ground].sort((a, b) => a - b)[Math.floor(cells / 4)];
  const inLow = wet.filter((i) => ground[i] <= lowGround).length;
  console.log(`${name}: ${(each * 1000).toFixed(0)} µs a step (${(each * 3).toFixed(2)} ms for three a frame) on this machine; after 20 s of rain and 60 s settling, ${wet.length} of ${cells} cells under water, ${inLow} of them in the lowest quarter of the ground`);
}
