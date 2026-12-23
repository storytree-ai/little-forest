# Her spirit-shadow character, reimagined on Claude Opus 5.6, 2026-12-24

increment_bb13f559de6e (ADR-0040 D10), the pilot of the 5.6 art pass. The same forest on seed 7 at 1280x800, built and
played in headless Chrome on the box; `before/` is main at 2c2c038. From `node packages/tablet/seen-spirit.ts <out>` and
`node packages/tablet/seen-dances.ts <out> /usr/bin/google-chrome dances`.

- [Close up, before and now](spirit-close.png), six times life size; [standing and on her way](spirit-before-after.png).
- The whole screen: standing [before](before/spirit-standing.png) and [now](spirit-standing.png); on her way
  [before](before/spirit-running.png) and [now](spirit-running.png).
- [Walking to a near tap, running to a far one and back](spirit-steps.png), as her tablet draws them.
- The first half of each dance, [before](before/dances-frames.png) and [now](dances-frames.png).

What changed: she was nine hard-edged frames shown one at a time. She is now a shadow puppet: a drawn outline cut at her
joints (the art factory's asset, made in both tools), posed afresh every frame by `src/spirit-puppet.ts`, so she moves
smoothly; her hair and skirt trail behind her by themselves; her edges are soft, a thin halo of moonlight goes round her,
brighter on each beat of a dance, and she has two small lit eyes that blink. Another dance is one function of poses and
its name in `DANCES`; it needs no new art.

Drawing rules that gave way, and why:

- ADR-0037 D1, one flat shade with no highlight: she is still unlit and one hue, but a little deeper at her head and
  thinner at her feet, with a halo and lit eyes. The halo finds her on the dark dirt and in the trees' shade as well as on
  green; the eyes give her a face. Neither is light on a body, so nothing models her in 3D.
- ADR-0035 D4 (and ADR-0037 D1's "every pose" as a drawn frame): the frames go, for a jointed puppet.

Kept: spirit-shadow as her colour, square to the camera, drawn at the depth of her feet, no sun shadow, nothing on her
head like a horn (a test watches it through every step of every dance).
