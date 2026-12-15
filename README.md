# little-forest

A cozy browser game in which a little forest spirit, floating to wherever a small child taps, plants, rains and shines
sun on a meadow, and bees and rabbits come when the meadow is right for them. A side project of Mick's, built
by his storytree factory. Its plan lives in the storytree project `little-forest`.

It is plain three.js (MIT) under Vite and TypeScript, a pnpm workspace with one package per story of the plan:

- `packages/look-and-sound`: how it looks and sounds (the meadow stage under its fixed camera).
- `packages/tablet`: running on her tablet (the toddler-safe page and its entry, published to GitHub Pages).
- `meadow`, `hands` and `animals` come with the increments that build them.

`pnpm test` runs the tests, `pnpm dev` serves the game locally, and `pnpm build` typechecks and builds it into
`packages/tablet/dist`. Main is published to GitHub Pages by `.github/workflows/pages.yml`.
