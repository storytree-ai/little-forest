import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { BoxGeometry, Color, DoubleSide, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, ShaderLib, Vector3 } from "three";

import { loadArtKinds, type ArtKinds, type ArtRecord } from "./art-kinds.ts";
import { danceFrame, FACING_POSES, SPIRIT_KIND, SPIRIT_POSES, buildForestSpirit, type ForestSpirit, type SpiritPose } from "./forest-spirit.ts";
import { AZIMUTH_DEGREES, buildMeadowStage, towardCamera } from "./meadow-stage.ts";

const folder = new URL("../art/assets/forest-spirit/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
const palette = (JSON.parse(readFileSync(new URL("../art/palette.json", import.meta.url), "utf8")) as { colours: Record<string, string> }).colours;

async function assetKinds(tool: "blender" | "sculta" = record.drawn): Promise<ArtKinds> {
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[tool].glb.file, folder)));
  return loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
}

// Which pose is shown, and where the shown pose's +X, +Y and +Z point and where it stands.
function shown(spirit: ForestSpirit): { pose: SpiritPose; x: Vector3; y: Vector3; z: Vector3; at: Vector3 } {
  const visible = SPIRIT_POSES.filter((pose) => spirit.poses[pose].visible);
  assert.equal(visible.length, 1, `one pose shown at a time (${visible.join(", ")})`);
  const pose = visible[0]!;
  const matrix = new Matrix4();
  spirit.poses[pose].getMatrixAt(0, matrix);
  const at = new Vector3();
  const turn = new Quaternion();
  matrix.decompose(at, turn, new Vector3());
  const axis = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(turn);
  return { pose, x: axis(1, 0, 0), y: axis(0, 1, 0), z: axis(0, 0, 1), at };
}

const toward = towardCamera().setY(0).normalize();
const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
// The way the screen's right runs over the ground.
const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));

// Runs it from (x, y) along the ground by (dx, dy) cells a second for a while at 60 frames a second; the poses it showed.
function run(spirit: ForestSpirit, from: { x: number; y: number; t: number }, dx: number, dy: number, seconds: number): SpiritPose[] {
  const poses: SpiritPose[] = [];
  for (let frame = 1; frame <= seconds * 60; frame += 1) {
    from.t += 1 / 60;
    from.x += dx / 60;
    from.y += dy / 60;
    spirit.place(from.x, from.y, from.t, true);
    poses.push(shown(spirit).pose);
  }
  return poses;
}

test("2.2 the forest spirit is drawn through the art seam in its poses, code-drawn figures standing in while it has no asset", async () => {
  const kinds = await loadArtKinds([]);
  const ramp = buildMeadowStage().ramp;
  const spirit = buildForestSpirit(kinds, ramp, 48);
  assert.deepEqual([...SPIRIT_POSES], ["stand", "run-a", "run-b", "run-c", "twirl", "stamp", "crouch", "leap", "sway"]);
  for (const pose of SPIRIT_POSES) {
    const mesh = spirit.poses[pose];
    assert.ok(mesh instanceof InstancedMesh);
    assert.equal(mesh.count, 1);
    assert.equal(mesh.userData.fromAsset, false, `no ${SPIRIT_KIND} asset: the placeholder`);
  }
  assert.equal(shown(spirit).pose, "stand", "it starts standing");
});

test("the spirit is one flat shade, a shadow: unlit, no vertex colours, no light, shading or highlight, seen from either side", async () => {
  const spirit = buildForestSpirit(await assetKinds(), buildMeadowStage().ramp, 48);
  for (const pose of SPIRIT_POSES) {
    const material = spirit.poses[pose].material as MeshBasicMaterial;
    assert.ok(material instanceof MeshBasicMaterial, `${pose}: unlit, so no light bands it`);
    assert.equal(material.vertexColors, false, `${pose}: its eyes and cheeks fall into the silhouette`);
    assert.equal(`#${material.color.getHexString()}`, palette["spirit-shadow"], `${pose}: in the spirit's shadow colour`);
    assert.equal(material.side, DoubleSide);
  }
});

test("lying square to the camera, the spirit is drawn at the depth of its feet, as a drawing is: what stands behind them never pokes through it", async () => {
  const spirit = buildForestSpirit(await assetKinds(), buildMeadowStage().ramp, 48);
  const material = spirit.poses.stand.material as MeshBasicMaterial;
  const shader = { vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader as never, undefined as never);
  assert.match(shader.vertexShader, /#include <project_vertex>[\s\S]*instanceMatrix \* vec4\( 0\.0, 0\.0, 0\.0, 1\.0 \)[\s\S]*gl_Position\.z =/, "every corner takes the depth of its feet");
});

test("2.2 the spirit stands where the hands put it, on the ground over its soft spot", async () => {
  const spirit = buildForestSpirit(await assetKinds(), buildMeadowStage().ramp, 48);
  spirit.place(30.5, 20.25, 0.5, false);
  const { pose, at } = shown(spirit);
  assert.equal(pose, "stand");
  assert.ok(Math.abs(at.x - (30.5 - 24)) < 1e-6 && Math.abs(at.z - (20.25 - 24)) < 1e-6, "over its meadow point");
  assert.ok(Math.abs(at.y) < 0.02, `its feet on the ground (${at.y.toFixed(3)})`);
  assert.ok(Math.abs(spirit.shadow.position.x - at.x) < 1e-6 && Math.abs(spirit.shadow.position.z - at.z) < 1e-6);
  assert.ok(spirit.shadow.position.y < 0.2, "its soft spot lies on the ground under it");
});

test("standing, the cut-out lies square to the camera's line of sight, so no thickness shows: a flat drawing", async () => {
  const spirit = buildForestSpirit(await assetKinds(), buildMeadowStage().ramp, 48);
  spirit.place(20, 20, 1, false);
  const { x, y } = shown(spirit);
  assert.ok(x.dot(towardCamera()) > 0.999, `its face (+X) square to the camera (${x.dot(towardCamera()).toFixed(4)})`);
  assert.ok(y.y > 0.5, "head up, feet down");
});

test("going to her tap, the spirit runs: the three run frames over and over, side on to the camera, facing the way it goes", async () => {
  const spirit = buildForestSpirit(await assetKinds(), buildMeadowStage().ramp, 48);
  const at = { x: 20, y: 20, t: 0 };
  spirit.place(at.x, at.y, at.t, false);
  // Toward the screen's right, at 4 cells a second, for a second.
  const poses = run(spirit, at, right.x * 4, right.z * 4, 1);
  assert.ok(!poses.slice(1).includes("stand"), "never standing while it goes");
  for (const frame of ["run-a", "run-b", "run-c"] as const) {
    const times = poses.filter((pose) => pose === frame).length;
    assert.ok(times >= 10 && times <= 30, `${frame} shown for a third of the run (${times} of 60 frames)`);
  }
  const changes = poses.filter((pose, i) => i > 0 && pose !== poses[i - 1]).length;
  assert.ok(changes >= 6 && changes <= 20, `a cartoon's frame rate, neither frozen nor a flicker (${changes} changes a second)`);
  const goingRight = shown(spirit);
  assert.ok(goingRight.x.clone().setY(0).normalize().dot(right) > 0.99, "running to the right, it faces right");
  assert.ok(goingRight.z.dot(towardCamera()) > 0.999, `its flat side square to the camera (${goingRight.z.dot(towardCamera()).toFixed(4)})`);

  run(spirit, at, -right.x * 4, -right.z * 4, 0.2);
  const goingLeft = shown(spirit);
  assert.ok(goingLeft.x.clone().setY(0).normalize().dot(right) < -0.99, "running to the left, it faces left");
  assert.ok(Math.abs(goingLeft.z.dot(towardCamera())) > 0.999, "its flat side square to the camera that way too");
  // Arrived: it stops, and stands facing her again.
  spirit.place(at.x, at.y, at.t + 1 / 60, false);
  assert.equal(shown(spirit).pose, "stand");
});

test("the run bounces: higher in flight than in its stride, never sinking into the ground", async () => {
  const spirit = buildForestSpirit(await assetKinds(), buildMeadowStage().ramp, 48);
  const at = { x: 20, y: 20, t: 0 };
  spirit.place(at.x, at.y, at.t, false);
  const heights = new Map<SpiritPose, number>();
  for (let frame = 0; frame < 60; frame += 1) {
    run(spirit, at, 4, 0, 1 / 60);
    const { pose, at: where } = shown(spirit);
    heights.set(pose, where.y);
  }
  assert.ok(heights.get("run-a")! >= 0 && heights.get("run-c")! > heights.get("run-a")! + 0.03, `flight ${heights.get("run-c")?.toFixed(3)} over stride ${heights.get("run-a")?.toFixed(3)}`);
});

test("the forest spirit is a thin, almost-2D shadow of a little girl in the spirit's own shadow colour, in both tools", async () => {
  const named = (r: number, g: number, b: number): string =>
    Object.keys(palette).find((name) => {
      const c = new Color(palette[name]);
      return Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b) < 0.02;
    }) ?? `unnamed ${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)}`;
  assert.deepEqual(record.states, [...SPIRIT_POSES]);
  for (const tool of ["blender", "sculta"] as const) {
    const kinds = await assetKinds(tool);
    for (const pose of record.states as SpiritPose[]) {
      const geometry = kinds.geometry(SPIRIT_KIND, pose, () => new BoxGeometry());
      const colour = geometry.getAttribute("color");
      const corners = new Map<string, number>();
      for (let i = 0; i < colour.count; i++) {
        const name = named(colour.getX(i), colour.getY(i), colour.getZ(i));
        corners.set(name, (corners.get(name) ?? 0) + 1);
      }
      const [body] = [...corners].sort((a, b) => b[1] - a[1])[0]!;
      assert.equal(body, "spirit-shadow", `${tool} ${pose}: its body is the spirit's shadow`);
      for (const gone of ["petal-violet", "petal-pink", "cream", "spirit-glow"]) assert.equal(corners.has(gone), false, `${tool} ${pose}: no ${gone}`);
      assert.ok(corners.has("shine") && corners.has("eye-dark"), `${tool} ${pose}: white eyes with dark pupils`);
      geometry.computeBoundingBox();
      const size = geometry.boundingBox!.getSize(new Vector3());
      // Standing or dancing it faces +X, so it is thin along X; side on, running, it is thin along Z.
      const facing = FACING_POSES.has(pose);
      const thin = facing ? size.x : size.z;
      // Against her standing height: crouching, she is shorter, as thin as ever.
      const tall = kinds.geometry(SPIRIT_KIND, "stand", () => new BoxGeometry());
      tall.computeBoundingBox();
      const standing = tall.boundingBox!.getSize(new Vector3()).y;
      assert.ok(thin < standing * 0.15, `${tool} ${pose}: a thin cut-out (${thin.toFixed(3)} thick, ${standing.toFixed(3)} tall standing)`);
      if (!facing) assert.ok(size.x > size.y * 0.4, `${tool} ${pose}: side on, mid-stride (${size.x.toFixed(3)} long)`);
    }
  }
});

test("ADR-0038 D1 the spirit's outline is a small girl's, its crown round: no leaf or anything horn-like rising from her head, in both tools", async () => {
  const leaf = new Color(palette["spirit-leaf"]);
  for (const tool of ["blender", "sculta"] as const) {
    const kinds = await assetKinds(tool);
    for (const pose of record.states as SpiritPose[]) {
      const geometry = kinds.geometry(SPIRIT_KIND, pose, () => new BoxGeometry());
      const colour = geometry.getAttribute("color");
      for (let i = 0; i < colour.count; i++) {
        const apart = Math.abs(colour.getX(i) - leaf.r) + Math.abs(colour.getY(i) - leaf.g) + Math.abs(colour.getZ(i) - leaf.b);
        assert.ok(apart > 0.02, `${tool} ${pose}: no leaf sprout at her crown`);
      }
      // Her hands are the top of her where her arms are up.
      if (pose === "leap" || pose === "sway") continue;
      geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      const height = box.max.y - box.min.y;
      // The top of her, across the cut-out's plane: along Z standing (it faces +X), along X side on.
      const position = geometry.getAttribute("position");
      const crown: number[] = [];
      for (let i = 0; i < position.count; i++) {
        if (position.getY(i) > box.max.y - height * 0.05) crown.push(FACING_POSES.has(pose) ? position.getZ(i) : position.getX(i));
      }
      const wide = Math.max(...crown) - Math.min(...crown);
      assert.ok(wide > height * 0.15, `${tool} ${pose}: the top of her is a round head, not a point (${(wide / height).toFixed(2)} of her height across)`);
    }
  }
});

test("the spirit's shade reads as a shadow and still stands out: darker than the forest's greens and ground, violet where they are green", () => {
  const luminance = (hex: string) => {
    const c = new Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  };
  const hue = (hex: string) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }).h * 360;
  const shade = palette["spirit-shadow"]!;
  for (const ground of ["kit-grass", "kit-grass-deep", "kit-olive", "ground-dirt", "ground-sand", "meadow-1", "meadow-3"]) {
    assert.ok(luminance(shade) < luminance(palette[ground]!) * 0.6, `darker than ${ground}, as a shadow is`);
  }
  assert.ok(hue(shade) > 240 && hue(shade) < 290, `violet (${hue(shade).toFixed(0)} degrees), where the forest is green`);
  for (const green of ["kit-shadow", "kit-pine", "kit-grass-deep"]) {
    const apart = Math.abs(hue(shade) - hue(palette[green]!));
    assert.ok(Math.min(apart, 360 - apart) > 120, `its hue far from ${green}'s, so it never sinks into the trees' shade`);
  }
});

// Every power is a dance (ADR-0040 D2), each its own and told apart without words.
const DANCES = ["green", "dig", "raise", "rain"] as const;
type Moment = ReturnType<typeof shown> & { lean: number };
function danced(spirit: ForestSpirit, dance: (typeof DANCES)[number]): Moment[] {
  return Array.from({ length: 120 }, (_, k) => {
    spirit.place(20, 20, 5 + k / 60, false, dance, k / 120);
    const now = shown(spirit);
    // How far she leans across the screen, in radians: right is positive.
    return { ...now, lean: Math.asin(now.y.dot(right)) };
  });
}

test("ADR-0040 D2 dancing, she is flat to the camera where she stopped, never squashed, and stands again when she has done", async () => {
  const spirit = buildForestSpirit(await assetKinds(), buildMeadowStage().ramp, 48);
  for (const dance of DANCES) {
    spirit.place(20, 20, 4, false);
    const where = shown(spirit).at.clone().setY(0);
    for (const now of danced(spirit, dance)) {
      const flat = FACING_POSES.has(now.pose) ? now.x : now.z;
      assert.ok(Math.abs(flat.dot(towardCamera())) > 0.999, `${dance}: her flat side square to the camera`);
      assert.ok(now.at.clone().setY(0).distanceTo(where) < 1e-9 && now.at.y >= -1e-9, "where she stopped, never into the ground");
      const matrix = new Matrix4();
      spirit.poses[now.pose].getMatrixAt(0, matrix);
      const scale = new Vector3().setFromMatrixScale(matrix);
      assert.ok(Math.abs(scale.y - scale.x) < 1e-6 && Math.abs(scale.z - scale.x) < 1e-6, "drawn as she is");
    }
    spirit.place(20, 20, 8, false);
    assert.equal(shown(spirit).pose, "stand");
  }
});

test("ADR-0040 D2 each dance is its own: she twirls to green, stamps the land down, leaps it up and sways for rain", async () => {
  const spirit = buildForestSpirit(await assetKinds(), buildMeadowStage().ramp, 48);
  const [green, dig, raise, rain] = DANCES.map((dance) => danced(spirit, dance)) as [Moment[], Moment[], Moment[], Moment[]];
  const poses = (moments: Moment[]) => [...new Set(moments.map((now) => now.pose))].sort();
  const highest = (moments: Moment[]) => Math.max(...moments.map((now) => now.at.y));
  const changes = (moments: Moment[]) => moments.filter((now, k) => k > 0 && (now.pose !== moments[k - 1]!.pose || now.x.dot(moments[k - 1]!.x) < 0)).length;

  assert.deepEqual(poses(green), ["run-b", "twirl"], "round and round, her arms out");
  const faced = green.filter((now, k) => k === 0 || now.pose !== green[k - 1]!.pose).map((now) => (now.pose === "twirl" ? now.x.dot(towardCamera()) > 0 ? "front" : "back" : now.x.dot(right) > 0 ? "right" : "left"));
  assert.deepEqual(faced.slice(0, 5), ["front", "right", "back", "left", "front"], "a turn at a time");

  assert.deepEqual(poses(dig), ["crouch", "stamp"]);
  const stamps = dig.filter((now, k) => now.pose === "stamp" && dig[k - 1]?.pose !== "stamp").map((now) => Math.sign(now.x.dot(towardCamera())));
  assert.deepEqual(stamps, [1, -1, 1, -1], "one foot, then the other");
  assert.ok(highest(dig) < 0.12, "down to the ground");

  assert.deepEqual(poses(raise), ["crouch", "leap"]);
  assert.ok(highest(raise) > 0.35 && highest(raise) > 3 * Math.max(highest(green), highest(dig), highest(rain)), `she leaps far higher than in any other (${highest(raise).toFixed(2)})`);
  const half = raise.length / 2;
  assert.ok(highest(raise.slice(half)) > highest(raise.slice(0, half)) + 0.05, "higher and higher, as the land does");

  assert.deepEqual(poses(rain), ["sway"], "her arms up all the while");
  assert.ok(Math.max(...rain.map((now) => now.lean)) > 0.15 && Math.min(...rain.map((now) => now.lean)) < -0.15, "leaning to one side and the other");
  for (const other of [green, dig, raise]) assert.ok(other.every((now) => Math.abs(now.lean) < 1e-6), "as no other dance does");
  for (const [k, moments] of [green, dig, raise, rain].entries()) assert.ok(changes(moments) <= 20, `${DANCES[k]}: frames slow enough to read (${changes(moments)} in two seconds)`);
});

test("ADR-0040 D2 her dances keep the powers' beats: a stamp lands and a leap leaves the ground halfway through each", () => {
  for (let beat = 0; beat < 4; beat += 1) {
    const at = (beat + 0.5) / 4;
    assert.deepEqual([danceFrame("dig", at - 0.01).pose, danceFrame("dig", at + 0.01).pose], ["stamp", "crouch"]);
    assert.deepEqual([danceFrame("raise", at - 0.01).pose, danceFrame("raise", at + 0.01).pose], ["crouch", "leap"]);
  }
});
