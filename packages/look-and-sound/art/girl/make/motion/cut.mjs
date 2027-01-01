import fs from "node:fs";
import { Quaternion } from "three";
import { even, headUp, plant, spread, standAs } from "./close.mjs";
import { about, clipOfGlb, fitter, FPS, headingOf, readBvh, readGlb, tracksFrom, V } from "./fit.mjs";
import { NEEDS, strideJudge } from "./stride.mjs";

const [vrm, folder, sitting, out] = process.argv.slice(2);
const tries = (process.argv[6]?.split(",") ?? []).map((word) => word.split("=")).filter((t) => t.length === 2);
const only = tries.length > 0 ? tries.map(([name]) => name) : process.argv[6]?.split(",");
const girl = readGlb(vrm);
const CLIPS = [
  { name: "stand", file: "POSE-child005-idle-002.bvh", from: 6, to: 16, kind: "still", blend: 0.8 },
  { name: "walk", file: "POSE-child004-walk-003.bvh", from: 17.7, to: 21.1, kind: "cycle", head: { gaze: 12, chest: 5 } },
  { name: "run", file: "POSE-child005-run_as_fast_as_you_can-001.bvh", from: 2, to: 3.8, kind: "cycle", join: "spread", even: 0.3, head: { gaze: 14, chest: 4 } },
  { name: "skip", file: "POSE-child005-skip-002.bvh", from: 14.6, to: 17.3, kind: "cycle" },
  { name: "happy", file: "POSE-child005-happy_walk-001.bvh", from: 10.5, to: 13.4, kind: "cycle" },
  { name: "jump", file: "POSE-child004-jump-001.bvh", from: 2.45, to: 4.5, kind: "once" },
  { name: "sit", file: null, from: 0, to: 99, kind: "whole" },
];
for (const [name, where] of tries) {
  const [file, from, to, share] = where.split(":");
  CLIPS.push({ name, file: `POSE-${file}.bvh`, from: +from, to: +to, kind: "cycle", join: "spread", even: +(share ?? 0) });
}
const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * q)];
const LEGS = { thigh: [0.1, 0.17, 1], calf: [0.02, -0.3, 1], foot: [0.12, 0.72, 0.62] };
function legsForward(pose) {
  for (const [side, out] of [["l", 1], ["r", -1]]) {
    let above = pose.placed[girl.index.pelvis].turn;
    for (const [bone, next] of [["thigh", "calf"], ["calf", "foot"], ["foot", "ball"]]) {
      const [a, b] = [girl.rest[girl.index[`${bone}_${side}`]], girl.rest[girl.index[`${next}_${side}`]]];
      const way = V(LEGS[bone][0] * out, LEGS[bone][1], LEGS[bone][2]).normalize();
      const turned = new Quaternion().setFromUnitVectors(b.at.clone().sub(a.at).normalize(), way).multiply(a.turn);
      pose.local[`${bone}_${side}`] = above.clone().invert().multiply(turned);
      above = turned;
    }
  }
}
const g = (bone) => girl.rest[girl.index[bone]];
fs.mkdirSync(out, { recursive: true });
for (const clip of CLIPS.filter((c) => only === undefined || only.includes(c.name))) {
  const own = clip.file === null;
  const source = own ? clipOfGlb(sitting) : readBvh(`${folder}/${clip.file}`);
  const fit = fitter(girl, source, own);
  const hz = 1 / source.step;
  const first = Math.max(0, Math.round(clip.from * hz));
  const last = Math.min(source.frames - 1, Math.round(clip.to * hz));
  const hipAt = fit.find("pelvis");
  const worlds = new Map();
  const world = (f) => {
    const k = Math.max(0, Math.min(source.frames - 1, Math.round(f)));
    if (!worlds.has(k)) worlds.set(k, source.pose(k));
    return worlds.get(k);
  };
  const hips = (f) => world(f)[hipAt].at;
  const facing = (f) => {
    const w = world(f);
    const across = w[fit.find("thigh_l")].at.clone().sub(w[fit.find("thigh_r")].at);
    return Math.atan2(-across.z, across.x);
  };
  let [start, end, heading, loop] = [first, last, facing((first + last) / 2), true];
  if (clip.kind === "cycle") {
    heading = headingOf(hips(first), hips(last));
    const ahead = V(Math.sin(heading), 0, Math.cos(heading));
    const swing = [];
    for (let f = first; f <= last; f += 1) swing.push(world(f)[fit.find("foot_l")].at.clone().sub(world(f)[fit.find("foot_r")].at).dot(ahead));
    const peaks = [];
    for (let k = 12; k < swing.length - 12; k += 1) if (swing[k] > 8 && swing[k] === Math.max(...swing.slice(k - 12, k + 13))) peaks.push(first + k);
    const judge = strideJudge(girl, source, fit);
    const strides = new Map(peaks.slice(0, -1).map((p, k) => [p, { until: peaks[k + 1], ...judge(p, peaks[k + 1]) }]));
    for (const [p, j] of strides) console.log(clip.name.padEnd(6), `stride ${(p / hz).toFixed(2)}-${(j.until / hz).toFixed(2)}s`, j.good ? "good" : `refused: ${j.why.join(", ")}`);
    const pairs = [];
    const poses = new Map(peaks.map((p) => [p, fit.fit(world(p)).local]));
    for (let a = 0; a < peaks.length; a += 1) for (let b = a + 1; b < peaks.length && b <= a + 2; b += 1) {
      const whole = b === a + 1 || judge(peaks[a], peaks[b]).good;
      if (!whole || peaks.slice(a, b).some((p) => !strides.get(p).good && (b === a + 1 || (strides.get(p).until - p) / hz >= NEEDS.seconds))) continue;
      const [one, two] = [poses.get(peaks[a]), poses.get(peaks[b])];
      const off = Object.keys(one).reduce((sum, k) => sum + one[k].angleTo(two[k]), 0) / Object.keys(one).length;
      pairs.push({ a: peaks[a], b: peaks[b], off: off - (b === a + 2 ? 0.03 : 0), steps: b - a });
    }
    pairs.sort((x, y) => x.off - y.off);
    if (pairs.length === 0) throw new Error(`${clip.name}: no good whole step found in ${strides.size}`);
    [start, end] = [pairs[0].a, pairs[0].b];
    heading = headingOf(hips(start), hips(end));
    clip.picked = `${pairs[0].steps} double steps, mismatch ${((pairs[0].off * 180) / Math.PI).toFixed(1)} deg`;
  }
  if (clip.kind === "once") loop = false;

  const seconds = (end - start) / hz;
  const count = Math.round(seconds * FPS);
  const turn = about(-heading);
  const from = hips(start).clone();
  const to = hips(end).clone();
  const poses = [];
  const at = (f) => {
    const pose = fit.fit(world(f), turn);
    const u = (f - start) / (end - start);
    const base = clip.kind === "cycle" ? from.clone().lerp(to, u) : clip.kind === "whole" ? V() : from.clone();
    const flat = hips(f).clone().sub(base);
    const pelvis = V(flat.x, hips(f).y, flat.z).applyQuaternion(turn).multiplyScalar(fit.scale);
    if (clip.kind === "whole") legsForward(pose);
    return { local: pose.local, placed: pose.placed, pelvis };
  };
  const closed = clip.join === "spread" ? spread(at, start, end, hz) : undefined;
  const blend = clip.kind === "once" || clip.kind === "whole" ? 0 : (clip.blend ?? 0.12);
  const frames = loop ? count : count + 1;
  for (let k = 0; k < frames; k += 1) {
    const f = start + ((end - start) * k) / count;
    const pose = (closed ?? at)(f);
    const left = seconds - k / FPS;
    if (closed === undefined && left < blend) {
      const w = 1 - left / blend;
      const ease = w * w * (3 - 2 * w);
      const before = at(f - (end - start));
      for (const bone of Object.keys(pose.local)) pose.local[bone].slerp(before.local[bone], ease);
      pose.pelvis.lerp(before.pelvis, ease);
    }
    poses.push(pose);
  }
  if (clip.even > 0) even(girl, poses, clip.even);
  const planted = closed === undefined ? undefined : plant(girl, poses, (Math.hypot(to.x - from.x, to.z - from.z) * fit.scale) / seconds);
  if (planted !== undefined) for (const pose of poses) pose.placed = standAs(girl, pose);
  const drops = [];
  const soles = [];
  for (const pose of poses) {
    const hip = pose.placed[girl.index.pelvis].at;
    const height = (bone) => pose.placed[girl.index[bone]].at.y - hip.y + pose.pelvis.y - g(bone).at.y;
    const low = Math.min(height("foot_l"), height("ball_l"), height("foot_r"), height("ball_r"));
    if (!Number.isFinite(low)) throw new Error(`${clip.name}: a frame without numbers`);
    drops.push(low);
    soles.push(["ball_l", "ball_r"].map((b) => ({ high: height(b), z: pose.placed[girl.index[b]].at.z - hip.z + pose.pelvis.z, x: pose.placed[girl.index[b]].at.x - hip.x + pose.pelvis.x })));
  }
  const settle = clip.kind === "whole" || planted !== undefined ? 0 : quantile(drops, 0.08);
  for (const pose of poses) pose.pelvis.y -= settle;
  let speed = clip.kind === "cycle" ? (Math.hypot(to.x - from.x, to.z - from.z) * fit.scale) / seconds : 0;
  const slides = [];
  for (let k = 0; k + 1 < soles.length; k += 1) for (const s of [0, 1]) if (Math.max(soles[k][s].high, soles[k + 1][s].high) < quantile(soles.map((o) => o[s].high), 0.1) + 0.008) slides.push((soles[k][s].z - soles[k + 1][s].z) * FPS);
  const path = speed;
  if (clip.kind === "cycle" && slides.length > 3) speed = slides.reduce((a, b) => a + b) / slides.length;
  if (planted !== undefined) {
    speed = planted.speed;
    clip.picked += `, feet planted L ${planted.stances.l.toFixed(2)} R ${planted.stances.r.toFixed(2)}, moved at most ${(planted.moved * 1000).toFixed(0)} mm`;
  }
  const travel = clip.kind === "once" ? poses.map((p) => [+p.pelvis.x.toFixed(4), +p.pelvis.z.toFixed(4)]) : undefined;
  if (travel !== undefined) for (const p of poses) [p.pelvis.x, p.pelvis.z] = [0, 0];
  if (clip.head !== undefined) headUp(girl, poses, clip.head);
  const { tracks, pelvis } = tracksFrom(poses, girl);
  const body = { name: clip.name, fps: FPS, frames, seconds: +(loop ? count / FPS : (frames - 1) / FPS).toFixed(4), loop, speed: +speed.toFixed(4), travel, tracks, pelvis };
  fs.writeFileSync(`${out}/${clip.name}.json`, JSON.stringify(body));
  const highs = poses.map((p) => p.pelvis.y);
  console.log(clip.name.padEnd(6), `${body.seconds}s`, `${frames} frames`, clip.picked ?? "", `path ${path.toFixed(2)} soles ${speed.toFixed(2)} m/s, planted ${slides.length}, slide spread ${slides.length ? (quantile(slides, 0.9) - quantile(slides, 0.1)).toFixed(2) : "-"}`, `hips ${Math.min(...highs).toFixed(3)}..${Math.max(...highs).toFixed(3)} (rest ${g("pelvis").at.y.toFixed(3)}) settle ${settle.toFixed(3)}`, travel === undefined ? "" : `travels ${travel.at(-1)}`);
}
