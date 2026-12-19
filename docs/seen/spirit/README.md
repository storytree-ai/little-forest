# The forest spirit becomes a flat shadow of a little girl, 2026-12-19

For increment_50efcca8697c (ADR-0037, amending ADR-0035): Mick said the spirit "still looks like a Play-Doh ... more
2D, more flat ... it looks like a shadow". PR 61's cut-out was lit and shaded by the game's toon light, with white
eyes, cheeks and a leaf, and leaned back only 25 degrees, so its edges and thickness showed. Now it is one flat
shade. Captured on its branch, built and played on the box (RTX 2060 through ANGLE, Chrome headless), on seed 7 with
the glade grown lush until rabbits came, by `node packages/tablet/seen-spirit.ts <out>`, at 1280x800 on a desktop
(1x); the close-ups are as big as her tablet draws them (1.5 device pixel ratio).

| what the increment asks | seen |
|---|---|
| beside the PR 61 spirit | [PR 61 above, now below](spirit-beside-pr61.png), standing and running |
| one flat shade, no shading, highlights or 3D volume | drawn unlit (`MeshBasicMaterial`, no vertex colours) in `spirit-shadow` (#4b4378): one flat violet, no light bands, no white eyes, cheeks or leaf; it lies square to the camera's line of sight (leaning back 50 degrees, the camera's own), standing and running, so no thickness shows |
| a little girl's outline | the art factory's outline: head with pigtails (a ponytail side on), A-line dress, thin arms and legs |
| runs about | as before: three run frames at ten a second toward her tap, facing the way it goes, bouncing in flight ([the frames](spirit-run-frames.png)) |
| found at a glance | the only dark violet thing in the forest, darker than every green and ground; [standing among the rabbits and flowers](spirit-standing.png) and [mid-run](spirit-running.png) |

Lying back, its head is over the ground behind its feet, where a flower there would poke through it, so it is drawn
at the depth of its feet, sorting like a drawing standing where its feet are; and it casts no sun shadow (a shadow
casts none), its soft spot staying under it.

- [the round ghost before it all, beside now](spirit-beside-old.png)

The frame budget, measured on the tablet's count with the flat spirit (`node packages/tablet/perf.ts`): every check
passed (p95 16.7 ms at 50:300 and 100:600 under 4x throttling; 58.1 to 60 fps at 6x).
