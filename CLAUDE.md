# Working on little-forest

little-forest is a cozy ecosystem game Mick is making for his young daughter: she grows a little forest whose plants
and animals depend on each other, to learn systems thinking early. The prototype is a browser game; a Samsung Android
tablet is the later target. It is built by agents for Mick. Its plan lives in the storytree project `little-forest`
(`.storytree/project.json`), so read the increment you are driving before you start.

- **The player cannot read yet.** Nothing she needs is carried by text: taps, pictures, motion and sound only.
- **Keep the child's name out of anything public-facing** (repository, page titles, commit messages, art).
- **Anything new on the screen comes with its record.** In the same pull request, a new element drawn over or beside the
  forest gets a contract saying what it is for, a row in `docs/screen-language.md`, and the contract's name in its file. Its
  place, look and taps follow the screen language, ADR-0058 (`storytree adr pull 58`). If nobody can say what it is for,
  do not draw it.
- **Work through without stopping for approval.** The checks, CI and Mick's review of the pull request are the gates.
  Stop only for a real decision only Mick can make; anything that costs money (a paid asset tool or model) is one.
- **Land work by a non-draft pull request** on storytree-ai/little-forest. Close the storytree increment when it merges.
- **A new animal or mechanic adds its own long run.** In the same pull request, add a run to `RUNS` in
  `packages/tablet/balance-runs.ts`: the forest left alone and sped up, saying what the new thing does to it over a long time
  and what must hold (ADR-0051 D11). Every run there must still pass: ordinary weather stays in balance, rain kept on floods,
  sun kept on makes desert, and the forest comes back from both. If one fails, tune the forest, not the run.
- **Test:** `pnpm test`, and `pnpm balance` (the long runs, a minute or two) when you change how the forest lives.
