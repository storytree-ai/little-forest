# little-forest

A cozy browser game in which a little forest spirit, floating to wherever a small child taps, plants, rains and shines
sun on a meadow, and bees and rabbits come when the meadow is right for them. A side project of Mick's, built
by his storytree factory. Its plan lives in the storytree project `little-forest`.

It is plain three.js (MIT) under Vite and TypeScript, a pnpm workspace with one package per story of the plan:

- `packages/meadow`: the living meadow, headless: a seeded, data-oriented simulation ticking at a fixed 10 Hz, in
  which grass regrows toward what water and sun let it hold and the flowers she plants grow from seedling to bloom.
- `packages/look-and-sound`: how it looks and sounds (the meadow stage under its fixed camera, the grass field
  coloured by its biomass, grass tufts, flowers in their mounds of soil and the forest spirit drawn in code, one
  instanced mesh per kind, the spirit through the art seam), and its art factory
  (`art/`: one folder per asset, made in headless Blender; `art/guide.md` says how, `pnpm art` runs it).
- `packages/tablet`: running on her tablet (the toddler-safe page, the game loop that pauses while the page is hidden,
  and its entry, published to GitHub Pages).
- `packages/hands`: her hands: her touches read forgivingly (a tap is a press under about 10 mm, held up to 5 s,
  firing on release; extra fingers, palms, the bottom strip, mashing and holdovers do nothing), aimed generously at
  what she planted, and the forest spirit that floats to the tap and plants on free ground, or makes what she planted
  wiggle. No tap ever removes or replaces anything.
- `animals` comes with the increment that builds it.

`pnpm test` runs the tests, `pnpm dev` serves the game locally, and `pnpm build` typechecks and builds it into
`packages/tablet/dist`. Main is published to GitHub Pages by `.github/workflows/pages.yml`.

`node packages/tablet/seen-meadow.ts docs/seen/living-meadow` screenshots the game on a fixed seed after a fixed
number of ticks (`?seed=7&ticks=60`) in headless Chrome and checks each ground cell's colour on screen against the
grass biomass of the same meadow grown headlessly.

`node packages/tablet/seen-hands.ts docs/seen/hands` plays a scripted run of touches through Chrome's touch input on
the same fixed meadow and checks the before and after pictures against the plant list and the spirit in the game's
state: every touch that should plant did, once, in its cell, every planted cell shows a seedling, and the spirit
stands at the last tap.
