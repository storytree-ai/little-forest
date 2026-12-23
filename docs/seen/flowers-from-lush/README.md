# No flower action: flowers open by themselves in lush grass and draw bees and butterflies, 2026-12-22

For increment_0b10378b6cfd, from Mick's voice note of 2026-12-21: "remove flowers. They seem out of place and don't
seem right. Instead, flowers should happen when naturally, whenever the grass grows and that space becomes lush ... and
that then we then would you start to attract insects and bugs ... your butterflies and your bees" (voice.note_b2eac94ffebe;
ADR-0039).

Captured on its branch, built and played on the box (Chrome headless through ANGLE), seed 7 at 1280x800 and at the
tablet's 1.5 device pixel ratio (touch), by `node packages/tablet/seen-flowers.ts docs/seen/flowers-from-lush`. All 16
of its checks passed (8 at each size).

| shot | what it shows |
| --- | --- |
| [panel](flowers-panel.png), [tablet](flowers-panel-tablet.png) | the right-hand panel: walk, green and dig, with no flowers picture |
| [greened](flowers-1-greened.png), [tablet](flowers-1-greened-tablet.png) | a patch of brown ground near the middle greened with four taps of green: grass, no flower |
| [flowering](flowers-2-flowering.png), [tablet](flowers-2-flowering-tablet.png) | a minute or two on, the patch's grass has grown lush and come into flower by itself (9 flowers in it) |
| [bees](flowers-3-bees.png), [close](flowers-3-bees-close.png), [tablet](flowers-3-bees-tablet.png) | bees and a butterfly have come to the flowers |

How it works (`packages/meadow/src/meadow.ts`):

- **No flowers action.** The panel holds walk, green and dig (`packages/hands/src/tray.ts`); no tap plants anything.
- **Lush grass flowers by itself.** A cell lush for 45 s (`LUSH_AFTER`, the same wait as long grass and bushes) whose
  grass stands at 0.6 or more (`FLOWER_GRASS`) opens a flower somewhere in it now and then (`FLOWER_RATE`, 1/150 a
  second a cell), never within 1.8 cells of another flower (`FLOWER_SPACING`). Grass that is thin (shade, drought,
  grazed) or green but not lush flowers not. They are wild flowers, so they count toward `WILD_MOST` and set seed like
  any flower, spreading where the ground is wet enough.
- **Bushes among them.** Long grass and shrubs keep 2.5 cells from each other as before, but only 1.1 cells
  (`SPROUT_SPACING`) from a flower, so a flowering green still grows its bushes and, later, a tree.
- **Bees and butterflies** were already drawn by blooms (`packages/animals/src/bees.ts`), so they come to these.

## Run again, 2026-12-22

Mended for the panel as it is now (increment_8b2c732063b6): since increment_5922b2a331de it holds walk, green, dig and
raise, so the panel check expects those four, still with no flowers picture. All 16 checks passed, 8 at each size. The
panel pictures above are from before raise came.

## Sooner, 2026-12-23

For increment_1094f2c2f5cf (ADR-0040 D4; Mick, voice.note_6fbe70dc89b8: "they can come out relatively quickly"). A cell
now flowers once lush for 15 s (`FLOWER_AFTER`, its own wait; long grass and bushes still wait `LUSH_AFTER`, 45 s), at
1/60 a second a cell (`FLOWER_RATE`), and a flower is full grown in 21 s (it was 25 s). In a simulated ordinary game the
first flower opens at 15 s (it was 46 s) and blooms at 36 s (it was 71 s). The pictures above are from before.
