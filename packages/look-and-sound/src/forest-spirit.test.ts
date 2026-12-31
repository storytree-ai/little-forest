import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Color, ShaderMaterial, Vector3 } from "three";

import { loadArtKinds, type ArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildForestSpirit, PICTURE, SPIRIT_COLOURS, SPIRIT_KIND, SPIRIT_SCALE, SPIRIT_VIEWS, type ForestSpirit, type SpiritDance, type SpiritIdle, WAKES_BY, WAKES_FROM } from "./forest-spirit.ts";
import { AZIMUTH_DEGREES, buildMeadowStage, towardCamera } from "./meadow-stage.ts";
import { between, createTrail, DANCES, FACE, goingPose, handAt, idlePose, IDLES, JOINTS, LAYERS, MOMENTS, PIECES, placePieces, posePiece, STAND, type Piece, type Point, type View } from "./spirit-puppet.ts";

const folder = new URL("../art/assets/forest-spirit/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
const palette = (JSON.parse(readFileSync(new URL("../art/palette.json", import.meta.url), "utf8")) as { colours: Record<string, string> }).colours;
const TOOLS = ["blender", "sculta"] as const;
const ramp = buildMeadowStage().ramp;

async function assetKinds(tool: "blender" | "sculta" = record.drawn): Promise<ArtKinds> {
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[tool].glb.file, folder)));
  return loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
}
const drawn = async (tool?: "blender" | "sculta"): Promise<ForestSpirit> => buildForestSpirit(await assetKinds(tool), ramp, 48);

// Where the corners of these pieces are now, across and up her own plane, in cells of her figure.
function corners(spirit: ForestSpirit, pieces: readonly Piece[] = PIECES): Point[] {
  const outline = spirit.outline[spirit.pose.view];
  return pieces.flatMap((piece) => {
    const [from, count] = [outline.from[piece], outline.corners[piece].length / 3];
    return Array.from({ length: count }, (_, k): Point => [outline.posed[(from + k) * 2]!, outline.posed[(from + k) * 2 + 1]!]);
  });
}
const span = (points: Point[], c: 0 | 1): [number, number] => [Math.min(...points.map((p) => p[c])), Math.max(...points.map((p) => p[c]))];
const middle = (points: Point[], c: 0 | 1): number => points.reduce((sum, p) => sum + p[c], 0) / points.length;
// Whether a point lies on a piece as it is drawn: in one of its triangles.
function covers(piece: Float32Array, [x, y]: Point): boolean {
  const side = (ax: number, ay: number, bx: number, by: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  for (let i = 0; i < piece.length; i += 9) {
    const [ax, ay, bx, by, cx, cy] = [piece[i]!, piece[i + 1]!, piece[i + 3]!, piece[i + 4]!, piece[i + 6]!, piece[i + 7]!];
    const d = [side(ax, ay, bx, by), side(bx, by, cx, cy), side(cx, cy, ax, ay)];
    if (d.every((k) => k >= -1e-7) || d.every((k) => k <= 1e-7)) return true;
  }
  return false;
}

const toward = towardCamera();
const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
// The way the screen's right runs over the ground.
const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
const FRAME = 1 / 60;

// Moves her along the ground at this many cells a second to the screen's right (or left, if less than 0), looking at
// her each frame; she starts from standing.
function go(spirit: ForestSpirit, speed: number, seconds: number, see: () => void = () => {}): void {
  spirit.place(20, 20, 1, false);
  for (let k = 1; k <= seconds * 60; k += 1) {
    spirit.place(20 + right.x * speed * k * FRAME, 20 + right.z * speed * k * FRAME, 1 + k * FRAME, true);
    see();
  }
}
const DANCE_NAMES = ["green", "rain"] as const satisfies readonly SpiritDance[];

test("ADR-0051 D3 poses ease in and out, across views and by the shortest turn", () => {
  const walking = { ...goingPose(0.2, 0), upperL: -0.8, spin: 2 * Math.PI - 0.1 };
  const standing = { ...STAND, upperL: 1.4, spin: 0.1 };
  const half = between(walking, standing, 0.5);
  assert.equal(half.view, "stand");
  assert.ok(Math.abs(half.upperL - 0.3) < 1e-9, `her arms meet between the poses (${half.upperL})`);
  assert.ok(Math.abs(Math.atan2(Math.sin(half.spin), Math.cos(half.spin))) < 1e-9, `through the turn shared by both ends, not backwards (${half.spin})`);
  const early = between({ ...STAND, upperL: 0 }, { ...STAND, upperL: 1 }, 0.1);
  assert.ok(Math.abs(early.upperL - 0.028) < 1e-9, `smoothstep starts gently (${early.upperL})`);
});

// Dances her through a dance, looking at her each frame.
function dances(spirit: ForestSpirit, dance: SpiritDance, see: (through: number) => void): void {
  spirit.place(20, 20, 1, false);
  for (let k = 0; k < 120; k += 1) {
    spirit.place(20, 20, 1 + (k + 1) * FRAME, false, dance, k / 120);
    see(k / 120);
  }
}

test("2.2 the spirit comes through the art seam in two views, every piece she bends at its own, plain strokes standing in while she has no asset", async () => {
  assert.deepEqual(record.states, [...SPIRIT_VIEWS]);
  for (const kinds of [await assetKinds("blender"), await assetKinds("sculta"), await loadArtKinds([])]) {
    const spirit = buildForestSpirit(kinds, ramp, 48);
    for (const view of SPIRIT_VIEWS) {
      assert.equal(spirit.outline[view].mesh.userData.fromAsset, kinds.has(SPIRIT_KIND));
      for (const piece of PIECES) assert.ok(spirit.outline[view].corners[piece].length >= 9, `${view}: her ${piece}`);
    }
    assert.equal(spirit.pose.view, "stand", "she starts standing, facing us");
    const [low, high] = span(corners(spirit), 1);
    assert.ok(Math.abs(low) < 0.02 && high > 0.65 && high < 0.73, `on the ground, her crown at ${high.toFixed(2)}`);
  }
});

test("her pieces meet at the joints they turn about, in both tools, so no pose pulls her apart", async () => {
  const meets: [keyof typeof JOINTS.stand, Piece, Piece][] = [
    ["neck", "body", "head"], ["shoulder", "body", "upperarml"], ["elbow", "upperarml", "forearml"],
    ["knee", "thighl", "shinl"], ["ankle", "shinl", "footl"], ["hip", "skirt", "thighl"],
  ];
  for (const tool of TOOLS) {
    const spirit = await drawn(tool);
    for (const view of SPIRIT_VIEWS) {
      for (const [joint, ...pieces] of meets) {
        for (const piece of pieces) assert.ok(covers(spirit.outline[view].corners[piece], JOINTS[view][joint]), `${tool} ${view}: her ${joint} is on her ${piece}`);
        if (view === "side" || !pieces[1].endsWith("l")) continue;
        const [u, v] = JOINTS[view][joint];
        const other = `${pieces[1].slice(0, -1)}r` as Piece;
        assert.ok(covers(spirit.outline[view].corners[other], [-u, v]), `${tool} ${view}: her other ${joint} is on her ${other}`);
      }
    }
  }
});

test("she is one flat shade in no light at all, in the palette's colours, seen whole through the picture of her outline", async () => {
  const { figure } = await drawn();
  assert.ok(figure.material instanceof ShaderMaterial && !figure.material.lights, "unlit, so no light shapes her");
  assert.deepEqual(SPIRIT_COLOURS, { shadow: palette["spirit-shadow"], halo: palette["petal-violet"], light: palette["spirit-glow"] });
  assert.equal(figure.material.uniforms.shade!.value.getHexString(), new Color(palette["spirit-shadow"]).getHexString());
  assert.match(figure.material.vertexShader, /modelViewMatrix \* vec4\( 0\.0, 0\.0, 0\.0, 1\.0 \)[\s\S]*gl_Position\.z =/, "drawn at the depth of her feet, so what stands behind them never pokes through her");
});

test("2.2 the spirit stands where the hands put her, on the ground over her soft spot, square to the camera", async () => {
  const spirit = await drawn();
  spirit.place(30.5, 20.25, 0.5, false);
  const at = new Vector3().setFromMatrixPosition(spirit.figure.matrix);
  assert.ok(Math.abs(at.x - (30.5 - 24)) < 1e-6 && Math.abs(at.z - (20.25 - 24)) < 1e-6, "over her meadow point");
  assert.ok(Math.abs(at.y) < 1e-6, "her feet on the ground");
  assert.ok(Math.abs(spirit.shadow.position.x - at.x) < 1e-6 && Math.abs(spirit.shadow.position.z - at.z) < 1e-6 && spirit.shadow.position.y < 0.2);
  const [x, y, z] = [new Vector3(), new Vector3(), new Vector3()];
  spirit.figure.matrix.extractBasis(x, y, z);
  assert.ok(z.dot(toward) > 0.999 && y.y > 0.5 && x.dot(right) > 0.999, "a flat drawing facing the camera, head up");
});

test("ADR-0038 D1 her outline is a small girl's: a big round head, long loose hair, a dress, short soft limbs, and nothing like a horn, in both tools", async () => {
  for (const tool of TOOLS) {
    const spirit = await drawn(tool);
    const see = (said: string): void => {
      const head = corners(spirit, ["head"]);
      const [, crown] = span(head, 1);
      const [left, far] = span(head, 0);
      // Her hair flies, but never up from her crown; only arms flung up, well clear of it, go higher.
      const over = corners(spirit, PIECES.filter((piece) => piece !== "head")).filter(([u, v]) => v > crown - 0.01 && u > left && u < far);
      assert.equal(over.length, 0, `${tool} ${said}: nothing rises over her head`);
      const top = head.filter(([, v]) => v > crown - 0.035);
      const [from, to] = span(top, 0);
      assert.ok(to - from > 0.08, `${tool} ${said}: her crown is round, not a point (${(to - from).toFixed(3)} across)`);
    };
    see("standing");
    const [low, high] = span(corners(spirit), 1);
    const wide = (pieces: Piece[]): number => {
      const [a, b] = span(corners(spirit, pieces), 0);
      return b - a;
    };
    const [chin] = span(corners(spirit, ["head"]), 1);
    assert.ok((high - chin) / (high - low) > 0.34, "a small child's head, more than a third of her");
    assert.ok(wide(["skirt"]) > 2 * wide(["body"]), "a full skirt");
    go(spirit, 1.5, 1, () => see("walking"));
    go(spirit, 10, 1, () => see("running"));
    for (const dance of DANCE_NAMES) dances(spirit, dance, () => see(dance));
  }
});

test("her hair is long and loose, no bunches: it falls from her head to her waist in one, in both tools and both views", async () => {
  for (const tool of TOOLS) {
    const { outline } = await drawn(tool);
    for (const view of SPIRIT_VIEWS) {
      const { head, hairl, hairr } = outline[view].corners;
      const on = (at: Point): boolean => [head, hairl, hairr].some((piece) => covers(piece, at));
      const locks = [...hairl, ...hairr].filter((_, k) => k % 3 === 1);
      assert.ok(Math.min(...locks) < JOINTS[view].pelvis[1] + 0.01, `${tool} ${view}: down to her waist (${Math.min(...locks).toFixed(2)})`);
      // Straight across below her chin it is one fall of hair from side to side, with no bare gap as between bunches.
      const across = view === "stand" ? [-0.12, 0.12] : [-0.1, -0.02];
      for (const v of [0.46, 0.42]) for (let u = across[0]!; u <= across[1]!; u += 0.02) assert.ok(on([u, v]), `${tool} ${view}: hair at ${u.toFixed(2)}, ${v}`);
    }
  }
});

test("ADR-0054 D1-D2 her natural head has no facial layer, eyes, lights or mouth, in either tool or view", async () => {
  for (const feature of ["face", "eyes", "shines", "mouth", "faceside", "eyesside", "shinesside", "mouthside"]) {
    assert.ok(!record.parts!.includes(feature), `${feature} is not a part of her`);
    assert.ok(!(PIECES as readonly string[]).includes(feature.replace(/side$/, "")), `${feature} is not posed`);
  }
  for (const tool of TOOLS) {
    const { outline } = await drawn(tool);
    for (const view of SPIRIT_VIEWS) {
      const { from, corners: pieces, mesh } = outline[view];
      const light = mesh.geometry.getAttribute("light");
      assert.ok(light.getY(from.hairl) < light.getY(from.head), `${tool} ${view}: her head is one quiet paper layer, with no pale mask or holes`);
      for (const piece of PIECES) for (let k = 0; k < pieces[piece].length / 3; k += 1) assert.equal(light.getX(from[piece] + k), 0, `${tool} ${view}: nothing on her head is lit (${piece})`);
      const drawnHead = outline[view].corners.head;
      const head = Array.from({ length: drawnHead.length / 3 }, (_, k): Point => [drawnHead[k * 3]!, drawnHead[k * 3 + 1]!]);
      const [left, right] = span(head, 0);
      const [chin, crown] = span(head, 1);
      assert.ok(right - left > 0.12 && crown - chin > 0.10, `${tool} ${view}: a whole face, not a small semicircle`);
      if (view === "stand") {
        const jaw = head.filter(([, v]) => v < chin + (crown - chin) * 0.22);
        const [jawLeft, jawRight] = span(jaw, 0);
        assert.ok(jawRight - jawLeft < (right - left) * 0.65, `${tool} ${view}: her jaw narrows to a chin`);
      } else {
        const nose = Math.max(...head.map(([u]) => u));
        const chinFront = Math.max(...head.filter(([, v]) => v < chin + (crown - chin) * 0.22).map(([u]) => u));
        assert.ok(nose > 0.125 && chinFront < nose - 0.02, `${tool} ${view}: a button nose and a chin tucked behind it, not a cut half-round`);
      }
    }
  }
  assert.ok(!("eyes" in STAND) && !("smile" in STAND), "no facial-expression controls remain");
});

test("ADR-0054 D3 her whole head turns and nods; her body, not a facial feature, carries dismay", async () => {
  const { outline } = await drawn();
  const still = createTrail().now;
  const posed = (piece: Piece, change: Partial<typeof STAND>): Point[] => {
    const pose = { ...STAND, ...change };
    const drawnAs = outline.stand.corners[piece];
    const out = new Float32Array((drawnAs.length / 3) * 2);
    posePiece(piece, drawnAs, pose, placePieces(pose)[piece], still, out, 0);
    return Array.from({ length: out.length / 2 }, (_, k): Point => [out[k * 2]!, out[k * 2 + 1]!]);
  };
  for (const piece of ["head"] as const) {
    assert.ok(middle(posed(piece, { turn: 0.3 }), 0) > middle(posed(piece, {}), 0) + 0.015, `${piece}: turns right`);
    assert.ok(middle(posed(piece, { turn: -0.3 }), 0) < middle(posed(piece, {}), 0) - 0.015, `${piece}: turns left`);
    assert.ok(middle(posed(piece, { nod: 1 }), 1) > middle(posed(piece, {}), 1) + 0.008, `${piece}: looks up`);
  }
  const dismay = MOMENTS.dismay(0.5);
  assert.ok(dismay.y < -0.12 && dismay.nod < -0.5 && Math.abs(dismay.x) < 0.03, "she sinks low on the spot, rather than bowing or stepping toward the fox");
  const hand = handAt(dismay);
  const neck = placePieces(dismay).head.at;
  assert.ok(hand[1] > neck[1] + 0.01 && hand[1] < neck[1] + 0.06 && Math.abs(hand[0] - neck[0]) < 0.04, "her drawn hands cover her bowed face, rather than hanging or flinging out like a dance");
  assert.ok(dismay.upperL > 2 && dismay.upperL < 2.6 && dismay.upperR > 2 && dismay.upperR < 2.6, "her elbows rise only enough to bring both hands to her face");
  assert.ok(dismay.lift < 0.01, "she cowers; she does not jump for joy");
});

test("every piece of her is drawn once whichever way she is seen, her hair behind her as she faces us and over her back as she spins", async () => {
  for (const layers of Object.values(LAYERS)) assert.deepEqual([...layers].sort(), [...PIECES].sort());
  const spirit = await drawn();
  const seen = new Set<string>();
  dances(spirit, "green", () => {
    const { mesh, facing, behind } = spirit.outline.stand;
    const back = Math.cos(spirit.pose.spin) < 0;
    assert.equal(mesh.geometry.index, back ? behind : facing);
    seen.add(String(back));
  });
  assert.equal(seen.size, 2);
});

test("she keeps inside the picture she is drawn from, whatever she does", async () => {
  const spirit = await drawn();
  const see = (said: string) => () => {
    const [left, far] = span(corners(spirit), 0);
    const [low, high] = span(corners(spirit), 1);
    assert.ok(left > -PICTURE.half + 0.03 && far < PICTURE.half - 0.03, `${said}: across (${left.toFixed(2)} to ${far.toFixed(2)})`);
    assert.ok(low > PICTURE.low + 0.03 && high < PICTURE.low + 2 * PICTURE.half - 0.03, `${said}: up (${low.toFixed(2)} to ${high.toFixed(2)})`);
  };
  go(spirit, 1.5, 1, see("walking"));
  go(spirit, 17, 1.5, see("running"));
  go(spirit, -17, 1.5, see("running left"));
  for (const dance of DANCE_NAMES) dances(spirit, dance, see(dance));
});

test("the renderer, which measures her outline to sort it before drawing, finds a whole sphere round her, never NaN", async () => {
  const spirit = await drawn();
  for (const running of [false, true]) {
    spirit.place(20, 20, running ? 2 : 1, running);
    const { geometry } = spirit.outline[spirit.pose.view].mesh;
    // As WebGLRenderer does, whether or not she is culled.
    if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere!;
    assert.ok(Number.isFinite(radius) && center.toArray().every(Number.isFinite), `${spirit.pose.view}: radius ${radius} about ${center.toArray()}`);
    for (const [u, v] of corners(spirit)) assert.ok(Math.hypot(u - center.x, v - center.y) <= radius, `${spirit.pose.view}: holds her corner at ${u}, ${v}`);
  }
});

test("going to a tap she is in profile, facing the way she goes, her legs passing each other; there, she stands facing us again", async () => {
  for (const speed of [1.5, -1.5, 10, -10]) {
    const spirit = await drawn();
    const apart: number[] = [];
    go(spirit, speed, 1, () => {
      assert.equal(spirit.pose.view, "side");
      apart.push(middle(corners(spirit, ["footl"]), 0) - middle(corners(spirit, ["footr"]), 0));
    });
    assert.equal(spirit.facingLeft, speed < 0);
    const face = middle(corners(spirit, ["head"]), 0) - JOINTS.side.neck[0];
    assert.equal(Math.sign(face), Math.sign(speed), "her face leads");
    const trail = middle(corners(spirit, ["hairl"]), 0) - middle(corners(spirit, ["head"]), 0);
    assert.equal(Math.sign(trail), -Math.sign(speed), "and her hair follows");
    const passes = apart.filter((now, k) => k > 0 && Math.sign(now) !== Math.sign(apart[k - 1]!)).length;
    assert.ok(passes >= 2 && passes <= 8, `her feet pass ${passes} times in a second: neither gliding nor a blur`);
    spirit.place(20, 20, 2.1, false);
    assert.equal(spirit.pose.view, "stand");
  }
});

test("near taps are a walk and far ones a run: running she leaves the ground, leans in and her hair streams; walking a foot is always down", async () => {
  const seen = async (speed: number) => {
    const spirit = await drawn();
    let [flight, lean, off] = [0, 0, 0];
    go(spirit, speed, 1, () => {
      flight = Math.max(flight, spirit.pose.lift);
      lean = spirit.pose.lean;
      off = Math.max(off, span(corners(spirit, ["footl", "footr"]), 1)[0] + spirit.pose.lift);
    });
    return { flight, lean, off, tail: middle(corners(spirit, ["hairl"]), 1) - middle(corners(spirit, ["head"]), 1) };
  };
  const [walk, run] = [await seen(1.5), await seen(10)];
  assert.ok(walk.flight < 0.001 && walk.off < 0.02, `walking, a foot is down (${walk.off.toFixed(3)})`);
  assert.ok(run.flight > 0.03 && run.off > 0.03, `running, she flies between her steps (${run.off.toFixed(3)})`);
  assert.ok(run.lean > walk.lean + 0.1 && run.tail > walk.tail + 0.03, "leaning in, her hair up behind her");
});

test("she never sinks into the ground, and moves smoothly: no corner of her jumps from one frame to the next", async () => {
  const spirit = await drawn();
  const steady = (said: string, most: number) => {
    let before: { view: View; left: boolean; at: Point[] } | undefined;
    return () => {
      const at = corners(spirit, PIECES.filter((piece) => !FACE.includes(piece)));
      const [low] = span(at, 1);
      assert.ok(low + spirit.pose.lift > -0.02, `${said}: her lowest at ${(low + spirit.pose.lift).toFixed(3)}`);
      if (before?.view === spirit.pose.view && before.left === spirit.facingLeft) {
        const moved = Math.max(...at.map(([u, v], k) => Math.hypot(u - before!.at[k]![0], v - before!.at[k]![1])));
        assert.ok(moved < most, `${said}: a corner moved ${moved.toFixed(3)} in a frame`);
      }
      before = { view: spirit.pose.view, left: spirit.facingLeft, at };
    };
  };
  go(spirit, 1.5, 1, steady("walking", 0.05));
  go(spirit, 10, 1, steady("running", 0.09));
  for (const dance of DANCE_NAMES) dances(spirit, dance, steady(dance, 0.15));
});

test("the spirit's shade reads as a shadow and still stands out: darker than the forest's greens and ground, violet where they are green", () => {
  const luminance = (hex: string) => {
    const c = new Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  };
  const hue = (hex: string) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }).h * 360;
  const shade = palette["spirit-shadow"]!;
  for (const ground of ["kit-grass", "kit-grass-deep", "kit-olive", "ground-dirt", "ground-sand"]) {
    assert.ok(luminance(shade) < luminance(palette[ground]!) * 0.6, `darker than ${ground}, as a shadow is`);
  }
  assert.ok(hue(shade) > 240 && hue(shade) < 290, `violet (${hue(shade).toFixed(0)} degrees), where the forest is green`);
  for (const green of ["kit-shadow", "kit-pine", "kit-grass-deep"]) {
    const apart = Math.abs(hue(shade) - hue(palette[green]!));
    assert.ok(Math.min(apart, 360 - apart) > 120, `its hue far from ${green}'s, so it never sinks into the trees' shade`);
  }
});

// Every power is a dance (ADR-0040 D2), each its own and told apart without words.
test("ADR-0040 D2 dancing, she faces the camera where she stopped, and stands again when she has done", async () => {
  const spirit = await drawn();
  for (const dance of DANCE_NAMES) {
    dances(spirit, dance, () => {
      const at = new Vector3().setFromMatrixPosition(spirit.figure.matrix);
      assert.equal(spirit.pose.view, "stand");
      assert.ok(Math.abs(at.x + 4) < 1e-9 && Math.abs(at.z + 4) < 1e-9 && at.y >= -1e-9, "where she stopped, never into the ground");
    });
    for (let k = 0; k < 30; k += 1) spirit.place(20, 20, 3.1 + k * FRAME, false);
    assert.deepEqual(spirit.pose, idlePose(3.1 + 29 * FRAME));
  }
});

test("ADR-0051 D3 a movement is still easing in a fifth of a second later, and an interruption starts from the blended pose", async () => {
  const spirit = await drawn();
  spirit.place(20, 20, 1, false);
  spirit.place(20, 20, 1.1, false, "green", 0);
  spirit.place(20, 20, 1.3, false, "green", 0.2);
  const target = DANCES.green(0.2);
  assert.ok(spirit.pose.upperL < target.upperL - 0.05, `her arms are still opening (${spirit.pose.upperL} toward ${target.upperL})`);
  const interrupted = spirit.pose.upperL;
  spirit.place(20, 20, 1.32, true);
  assert.equal(spirit.pose.view, "side");
  assert.ok(Math.abs(spirit.pose.upperL - interrupted) < 0.05, "walking begins from where her arms had reached, not the walk's first frame");
});

test("ADR-0040 D2 each dance is its own: she skips and turns slowly to green and sways for rain", async () => {
  const kinds = await assetKinds();
  const seen = Object.fromEntries(
    DANCE_NAMES.map((dance) => {
      const spirit = buildForestSpirit(kinds, ramp, 48);
      const moments: { lift: number; lean: number; spin: number; skirt: number; hands: number; foot: number; other: number; crown: number }[] = [];
      dances(spirit, dance, () => {
        const [a, b] = span(corners(spirit, ["skirt"]), 0);
        moments.push({
          lift: spirit.pose.lift, lean: spirit.pose.lean, spin: spirit.pose.spin, skirt: b - a, crown: span(corners(spirit, ["head"]), 1)[1],
          hands: middle(corners(spirit, ["forearml", "forearmr"]), 1), foot: span(corners(spirit, ["footl"]), 1)[0], other: span(corners(spirit, ["footr"]), 1)[0],
        });
      });
      return [dance, moments];
    }),
  ) as Record<SpiritDance, { lift: number; lean: number; spin: number; skirt: number; hands: number; foot: number; other: number; crown: number }[]>;
  const most = (dance: SpiritDance, of: "lift" | "lean" | "spin" | "skirt" | "hands" | "foot" | "other") => Math.max(...seen[dance].map((now) => now[of]));

  assert.ok(most("green", "spin") > 1.9 * 2 * Math.PI && most("green", "spin") < 2.1 * 2 * Math.PI, "two slow turns, not the old four in two seconds");
  assert.ok(most("green", "lift") > 0.035, `a little skipping hop on each beat (${most("green", "lift").toFixed(3)})`);
  assert.ok(DANCES.green(0.125).footLv > DANCES.green(0.125).footRv + 0.02, "the first skip lifts one foot");
  assert.ok(DANCES.green(0.375).footRv > DANCES.green(0.375).footLv + 0.02, "the next lifts the other");
  assert.ok(most("green", "skirt") > 0.36, `her skirt flying out (${most("green", "skirt").toFixed(2)} across)`);
  assert.equal(most("rain", "spin"), 0, "as her rain dance does not");

  const swaying = seen.rain.slice(15, 105);
  assert.ok(Math.min(...swaying.map((now) => now.hands)) > JOINTS.stand.shoulder[1] + 0.02, "her arms up all the while");
  assert.ok(most("rain", "lean") > 0.25 && Math.min(...seen.rain.map((now) => now.lean)) < -0.25, "bending to one side and the other");
});

test("ADR-0040 D2 her dances keep the powers' beats: she glows halfway through each, as the power works", () => {
  for (let beat = 0; beat < 4; beat += 1) {
    const at = (beat + 0.5) / 4;
    for (const dance of DANCE_NAMES) {
      assert.ok(DANCES[dance](at).glow > 0.95 && DANCES[dance](beat / 4).glow < 0.05, `${dance}: brightest on the beat`);
    }
  }
});

test("her hair and skirt follow by themselves, so a dance is only a pose at each moment: thrown out as she spins", async () => {
  const spirit = await drawn();
  const hair = (): number => {
    const [a, b] = span(corners(spirit, ["hairl", "hairr"]), 0);
    return b - a;
  };
  const still = hair();
  let spinning = 0;
  dances(spirit, "green", () => (spinning = Math.max(spinning, hair())));
  assert.ok(spinning > still + 0.08, `spinning, her hair flies out (${still.toFixed(2)} to ${spinning.toFixed(2)})`);
  spirit.place(20, 20, 9, false);
  for (let k = 0; k < 120; k += 1) spirit.place(20, 20, 9 + k * FRAME, false);
  assert.ok(Math.abs(hair() - still) < 0.03, "and they come to rest");
});

test("ADR-0051 D6 her opening dance skips along: feet planted, then from foot to foot with her arms out, and up to settle, never spinning", async () => {
  const spirit = await drawn();
  const FRAMES = 480;
  const moments: { hands: number; feet: readonly [number, number]; spin: number; lean: number; lift: number }[] = [];
  let before: Point[] | undefined;
  for (let k = 0; k <= FRAMES; k += 1) {
    spirit.place(20, 20, 1 + k * FRAME, false, "wakes", k / FRAMES);
    const at = corners(spirit, PIECES.filter((piece) => !FACE.includes(piece)));
    const [low, high] = span(at, 1);
    const [left, far] = span(at, 0);
    assert.ok(low + spirit.pose.lift > -0.02, `never into the ground (${(low + spirit.pose.lift).toFixed(3)} at ${k})`);
    assert.ok(high < PICTURE.low + 2 * PICTURE.half - 0.03 && left > -PICTURE.half + 0.03 && far < PICTURE.half - 0.03, `inside her picture (${high.toFixed(2)}, ${left.toFixed(2)} to ${far.toFixed(2)} at ${k})`);
    if (before !== undefined) assert.ok(Math.max(...at.map(([u, v], i) => Math.hypot(u - before![i]![0], v - before![i]![1]))) < 0.05, `smoothly and slowly (${k})`);
    before = at;
    const { pose } = spirit;
    moments.push({ hands: middle(corners(spirit, ["forearml", "forearmr"]), 1), feet: [pose.footLv, pose.footRv], spin: pose.spin, lean: pose.lean, lift: pose.lift });
  }
  const planted = moments.slice(0, Math.floor(WAKES_FROM * FRAMES));
  assert.ok(planted.every(({ lift, feet }) => lift === 0 && Math.max(...feet) < JOINTS.stand.ankle[1] + 0.005), "her feet planted first");
  const skips = moments.slice(Math.ceil(WAKES_FROM * FRAMES), Math.floor(WAKES_BY * FRAMES));
  const steps = skips.filter(({ feet }) => Math.abs(feet[0] - feet[1]) > 0.03).map(({ feet }) => feet[0] > feet[1]);
  assert.ok(steps.filter((left, k) => k > 0 && left !== steps[k - 1]).length >= 5, "then from one foot to the other");
  const hops = skips.filter(({ lift }, k) => k > 0 && k < skips.length - 1 && lift > 0.03 && lift > skips[k - 1]!.lift && lift >= skips[k + 1]!.lift).length;
  assert.ok(hops >= 6 && hops <= 10, `in little hops, none hurried (${hops})`);
  assert.ok(Math.max(...moments.slice(skips.length).map(({ hands }) => hands)) > JOINTS.stand.shoulder[1] + 0.12, "and lifts her arms to the sky");
  assert.ok(moments.every(({ spin }) => spin === 0), "she never spins, as she does to green");
  assert.ok(moments.every(({ lean }) => Math.abs(lean) < 0.15), "nor sways far over, as for rain");
  assert.ok(Math.abs(moments.at(-1)!.lift) < 1e-6, "and ends on her feet");
});

// Left alone (ADR-0047 D2): each idle played through as hands' idles.ts runs it, this many seconds long.
const IDLE_NAMES = ["about", "offers", "smells", "trails", "plays", "watches", "sits", "lies"] as const satisfies readonly SpiritIdle[];
function idles(spirit: ForestSpirit, doing: SpiritIdle, see: (seconds: number) => void, { side = 1, length = 6, held = 0 }: { side?: 1 | -1; length?: number; held?: number } = {}): void {
  spirit.place(20, 20, 1, false);
  for (let k = 0; k <= length * 60; k += 1) {
    spirit.place(20, 20, 1 + (k + 1) * FRAME, false, undefined, 0, { doing, seconds: k * FRAME, left: length - k * FRAME, side, held });
    see(k * FRAME);
  }
}

test("ADR-0047 D2 each idle is whole: on the ground, inside her picture, smooth from frame to frame, to either side", async () => {
  const spirit = await drawn();
  for (const doing of IDLE_NAMES) for (const side of [1, -1] as const) for (const held of [0, 1]) {
    let before: { view: View; at: Point[] } | undefined;
    idles(spirit, doing, (seconds) => {
      const at = corners(spirit, PIECES.filter((piece) => !FACE.includes(piece)));
      const said = `${doing} ${side} at ${seconds.toFixed(2)}`;
      const [low, high] = span(at, 1);
      const [left, far] = span(at, 0);
      assert.ok(low + spirit.pose.lift > -0.04, `${said}: her lowest at ${low.toFixed(3)}`);
      assert.ok(high < PICTURE.low + 2 * PICTURE.half - 0.03 && left > -PICTURE.half + 0.02 && far < PICTURE.half - 0.02, `${said}: inside (${left.toFixed(2)} to ${far.toFixed(2)})`);
      if (before?.view === spirit.pose.view) assert.ok(Math.max(...at.map(([u, v], k) => Math.hypot(u - before!.at[k]![0], v - before!.at[k]![1]))) < 0.09, `${said}: smooth`);
      before = { view: spirit.pose.view, at };
    }, { side, held });
  }
});

test("ADR-0047 D2 each idle is told by her shape: bending to a flower, a hand out to a rabbit, low to the water, sitting, lying", async () => {
  const seen = async (doing: SpiritIdle, side: 1 | -1 = 1) => {
    const spirit = await drawn();
    const hands: number[] = [];
    let crown = 0;
    let out = 0;
    let low = 1;
    let nod = 1;
    let leaning = 0;
    idles(spirit, doing, (seconds) => {
      if (seconds < 1.6 || seconds > 4.4) return;
      const at = corners(spirit, ["forearml"]);
      crown = Math.max(crown, span(corners(spirit, ["head"]), 1)[1]);
      out = Math.max(out, ...at.map(([u]) => u * side));
      low = Math.min(low, span(at, 1)[0]);
      nod = Math.min(nod, spirit.pose.nod);
      leaning = Math.max(leaning, spirit.pose.lean);
      hands.push(middle(at, 0));
    }, { side });
    return { crown, out, low, nod, leaning, sweep: Math.max(...hands) - Math.min(...hands), left: spirit.facingLeft };
  };
  const stands = JOINTS.stand.neck[1] + 0.23;
  const [offers, smells, trails, sits, lies] = [await seen("offers"), await seen("smells"), await seen("trails"), await seen("sits"), await seen("lies")];
  assert.ok(smells.crown < stands - 0.03 && smells.nod < -0.2 && smells.leaning > 0.8, "she bends her whole body and tips her head down to breathe the flower in");
  assert.ok(offers.out > 0.22 && offers.crown < stands - 0.06, `a hand out, low (${offers.out.toFixed(2)})`);
  assert.ok(trails.low < 0.06 && trails.sweep > 0.03, `her fingers down in the water, to and fro (${trails.low.toFixed(2)}, ${trails.sweep.toFixed(2)})`);
  assert.ok(sits.crown < 0.56 && lies.crown < sits.crown - 0.08, `sitting (${sits.crown.toFixed(2)}), and lying lower still (${lies.crown.toFixed(2)})`);
  const rest = IDLES.lies(3, 3, 0);
  const later = IDLES.lies(3.7, 3.7, 0);
  assert.ok(rest.lean > 1.3 && Math.abs(rest.head) < 0.2 && Math.abs(rest.nod) < 0.08, "her head lies with her body, nearly still: rest, not a crouch or a sad rock");
  assert.ok(Math.abs(rest.footLv - later.footLv) < 0.01 && Math.abs(rest.footRv - later.footRv) < 0.01, "her feet rest behind her, not kicking in distress");
  assert.equal((await seen("offers", -1)).left, true, "to the side it is on");
});

test("ADR-0052 D4, ADR-0054 D3 she watches an animal with her head and body: pointing it out, bowing to one on the ground and tipping back to one in the air", async () => {
  const seen = async (high: number, side: 1 | -1 = 1) => {
    const spirit = await drawn();
    let [pointed, lean, nod, hop] = [0, 0, 0, 0];
    let before: { view: View; at: Point[] } | undefined;
    spirit.place(20, 20, 1, false);
    for (let k = 0; k <= 8 * 60; k += 1) {
      const seconds = k * FRAME;
      spirit.place(20, 20, 1 + (k + 1) * FRAME, false, undefined, 0, { doing: "watches", seconds, left: 8 - seconds, side, held: 0, high });
      const at = corners(spirit);
      assert.ok(span(at, 1)[1] < PICTURE.low + 2 * PICTURE.half - 0.03 && span(at, 0)[0] > -PICTURE.half + 0.02 && span(at, 0)[1] < PICTURE.half - 0.02, `inside her picture (${high}, ${seconds.toFixed(2)})`);
      if (before?.view === spirit.pose.view) assert.ok(Math.max(...at.map(([u, v], i) => Math.hypot(u - before!.at[i]![0], v - before!.at[i]![1]))) < 0.09, `smooth (${high}, ${seconds.toFixed(2)})`);
      before = { view: spirit.pose.view, at };
      pointed = Math.max(pointed, ...corners(spirit, ["forearml"]).map(([u]) => u * side));
      if (seconds > 3 && seconds < 4) [lean, nod] = [spirit.pose.lean, spirit.pose.nod];
      hop = Math.max(hop, spirit.pose.lift);
    }
    return { pointed, lean, nod, hop, left: spirit.facingLeft };
  };
  const [low, high, left] = [await seen(-1), await seen(1), await seen(0, -1)];
  assert.ok(low.pointed > 0.2 && high.pointed > 0.1, `an arm out to it (${low.pointed.toFixed(2)}, ${high.pointed.toFixed(2)})`);
  assert.ok(low.lean > high.lean + 0.25 && low.nod < -0.3 && high.nod > 0.5, `her body and head go with it (${JSON.stringify({ low, high })})`);
  assert.equal(left.left, true, "to the side it is on");
});

test("ADR-0052 D4 as an animal passes her she turns round to it, seen to turn, not flipped over in a frame", async () => {
  const spirit = await drawn();
  const wide = (): number => {
    const [a, b] = span(corners(spirit), 0);
    return b - a;
  };
  const watch = (from: number, side: 1 | -1, frames: number, see: () => void = () => {}): void => {
    for (let k = 0; k < frames; k += 1) {
      spirit.place(20, 20, from + k * FRAME, false, undefined, 0, { doing: "watches", seconds: from + k * FRAME, left: 5, side, held: 0, high: 0 });
      see();
    }
  };
  watch(3, 1, 60);
  const whole = wide();
  const widths: number[] = [];
  watch(4, -1, 30, () => widths.push(wide()));
  assert.ok(Math.min(...widths) < whole * 0.5, "she is seen narrower as she comes round");
  assert.ok(widths[0]! > whole * 0.6 && widths.at(-1)! > whole * 0.8 && spirit.facingLeft, "from one side to the other");
});

test("2.2 ADR-0051 D2 she shows at once that she has noticed a tap: standing she lights up and throws up her arms; dancing or walking she lights up", async () => {
  const spirit = await drawn();
  const hands = (): number => middle(corners(spirit, ["forearml", "forearmr"]), 1);
  spirit.place(20, 20, 1, false);
  const [was, crown] = [hands(), spirit.pose.lift];
  for (let k = 1; k <= 9; k += 1) spirit.place(20, 20, 1 + k * FRAME, false, undefined, 0, undefined, { noticed: { through: k / 36, side: 1 } });
  assert.ok(spirit.pose.glow > 0.6 && spirit.pose.lift > crown + 0.02 && hands() > was + 0.1, `within a sixth of a second (${spirit.pose.glow.toFixed(2)}, ${spirit.pose.lift.toFixed(3)}, ${(hands() - was).toFixed(2)})`);
  assert.ok(spirit.pose.lean > 0.05, "toward where it was");
  let most = 0;
  for (let k = 10; k <= 36; k += 1) {
    spirit.place(20, 20, 1 + k * FRAME, false, undefined, 0, undefined, { noticed: { through: k / 36, side: 1 } });
    most = Math.max(most, span(corners(spirit), 1)[1]);
  }
  assert.ok(most < PICTURE.low + 2 * PICTURE.half - 0.03, "inside her picture");
  assert.ok(spirit.pose.glow < 0.05 && spirit.pose.lift < 0.01, "and it is over");
  spirit.place(20, 20, 3, false, "green", 0.25, undefined, { noticed: { through: 0.4, side: 1 } });
  assert.ok(spirit.pose.glow > 0.8, "in a dance, between its beats");
});

test("ADR-0047 D7 after a rabbit she runs with both arms out before her, unlike a walk at the same pace", async () => {
  const reach = async (chasing: boolean): Promise<number> => {
    const spirit = await drawn();
    let least = Infinity;
    spirit.place(20, 20, 1, false);
    for (let k = 1; k <= 90; k += 1) {
      spirit.place(20 + right.x * 2.5 * k * FRAME, 20 + right.z * 2.5 * k * FRAME, 1 + k * FRAME, true, undefined, 0, undefined, { chasing });
      if (k > 40) least = Math.min(least, middle(corners(spirit, ["forearml"]), 0), middle(corners(spirit, ["forearmr"]), 0));
    }
    return least;
  };
  assert.ok((await reach(true)) > 0.1 && (await reach(false)) < 0.02);
});

test("ADR-0047 D2 her hand is where it is drawn, for a butterfly to come to, and walking off she is up at once", async () => {
  const spirit = await drawn();
  for (const side of [1, -1] as const) {
    idles(spirit, "sits", () => {}, { side, held: 1 });
    const hand = spirit.hand(new Vector3()).sub(new Vector3().setFromMatrixPosition(spirit.figure.matrix));
    assert.ok(hand.dot(right) * side > 0.15 && hand.y > 0.1, `out before her, off the ground (${hand.toArray().map((k) => k.toFixed(2))})`);
  }
  for (let k = 1; k <= 12; k += 1) spirit.place(20 + right.x * 0.05 * k, 20 + right.z * 0.05 * k, 8 + k * FRAME, true);
  assert.ok(span(corners(spirit, ["head"]), 1)[1] > 0.6, "walking within a fifth of a second");
});

test("2.23 the top of her hair is where it is drawn, standing or sitting, for a bee to settle on", async () => {
  const spirit = await drawn();
  const top = (): number => spirit.hair(new Vector3()).sub(new Vector3().setFromMatrixPosition(spirit.figure.matrix)).length() / SPIRIT_SCALE;
  spirit.place(20, 20, 1, false);
  const standing = top();
  const drawnTop = (): number => span(corners(spirit, ["head", "hairl", "hairr"]), 1)[1];
  assert.ok(Math.abs(standing - drawnTop()) < 0.04, `${standing} against ${drawnTop()}`);
  idles(spirit, "sits", () => {}, { side: 1, held: 0 });
  assert.ok(top() < standing - 0.1, "lower as she sits");
});
