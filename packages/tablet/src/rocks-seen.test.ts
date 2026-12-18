import { test } from "node:test";
import assert from "node:assert/strict";

import { Vector3 } from "three";

import { createTray, TRAY_REACH_PX } from "@little-forest/hands/tray";
import { BOTTOM_STRIP } from "@little-forest/hands/taps";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

// Her tablet's screen, in CSS px, and how far a rock's foot keeps in from its edges and from the tray's buttons, so the
// whole rock is seen and none sits under a button.
const [WIDTH, HEIGHT] = [1280, 800];
const CLEAR_PX = 40;

test("the meadow's boulders and stone heaps stand where the game's camera sees them, clear of the tray and her wrists' strip", () => {
  const stage = buildMeadowStage();
  stage.resize(WIDTH, HEIGHT);
  stage.camera.updateMatrixWorld();
  const buttons = createTray().layout(WIDTH, HEIGHT);
  const half = MEADOW_SIZE / 2;
  const rocks = sceneryPieces(MEADOW_SIZE).filter((piece) => piece.kind === "boulder" || piece.kind === "stone-heap");
  const problems: string[] = [];
  for (const rock of rocks) {
    const at = new Vector3(rock.x - half, 0.3, rock.y - half).project(stage.camera);
    const [cx, cy] = [((at.x + 1) / 2) * WIDTH, ((1 - at.y) / 2) * HEIGHT];
    const where = `the ${rock.id} at cell (${rock.x.toFixed(1)}, ${rock.y.toFixed(1)}), on screen at (${cx.toFixed(0)}, ${cy.toFixed(0)})`;
    if (cx < CLEAR_PX || cx > WIDTH - CLEAR_PX || cy < CLEAR_PX || cy > HEIGHT * (1 - BOTTOM_STRIP) - CLEAR_PX) problems.push(`${where} is off her screen`);
    const reach = TRAY_REACH_PX + CLEAR_PX;
    if (buttons.some((button) => cx > button.x - reach && cx < button.x + button.width + reach && cy > button.y - reach && cy < button.y + button.height + reach)) problems.push(`${where} is under the tray`);
  }
  assert.deepEqual(problems, []);
  const heaps = rocks.filter((rock) => rock.kind === "stone-heap").length;
  assert.ok(heaps >= 3 && rocks.length - heaps >= 5, `boulders and stone heaps enough to see (${rocks.length - heaps} and ${heaps})`);
});
