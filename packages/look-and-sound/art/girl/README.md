# The girl Mick locked

On 31 December 2026 Mick locked her: "we lock this girl in as she is and she becomes the foundation" (ADR-0061). These are
her files, as he locked them. The game draws her (`../../src/locked-girl.ts`) only on a page
a parent opens with `?girl`, till he says she takes the flat girl's place. Without it, nothing here is fetched.

| File | What it is |
| --- | --- |
| `girl.vrm` | The girl: one model with a skeleton, and springs for her dress and hair (VRM 1.0) |
| `girl.json` | Her measurements |
| `movements/` | Her movements, one file each |
| `movements.json` | Where each movement came from |
| `make/` | The Blender scripts that made her, and in `make/motion/` the scripts that cut her movements from recordings |
| `look/wind.js` | The calmer wind on her dress as she goes, which the game's own code follows |
| `SHA256SUMS` | The list she was locked with. It names every file of that day, those left out included |

`pnpm test` (and `pnpm art check`) holds them to that list, byte for byte. Her body, skeleton, hair, dress and look change
only by Mick's word, as a new version he locks. The label inside her model says others may not reuse her: that stays too.

**Changed since, on his word.** On 1 January 2027, asked about a mended run, a walk with her head up and a calmer wind on her dress,
he said "Use all three" (question_23798fd2153f). They are `movements/run.json`, `movements/walk.json` and `look/wind.js`, held by
checksums of their own in `../check/girl.ts`. The run and walk in the list are the first ones, which never go in.

**Left out**, and kept with ADR-0061 as `girl-v1.tar.gz` (`storytree media get`): her first run and walk, and the code of her look, `look/girl.js`, which the game will have its own copy of. Her `.blend` files and the
page that shows her are large and can be made again, so they are only on the Mint box, in
`~/little-forest-girl-trial/girl-v1`.

## Adding a movement

One movement is one file in `movements/`: `fps`, `frames`, `seconds`, `loop`, `speed` in metres a second at her size,
`tracks` (each bone's own turns, four numbers a frame) and `pelvis` (three numbers a frame). One that is not a loop also
has `travel`. Name it in `movements.json`:

- cut from a recording: `{ "from": "<work>", "recording": "<its file>" }`, the work with its credit in `../../credits.json`;
- posed on her skeleton: `{ "posed": "<what for>" }`.

Bring in no new recordings without Mick's word. Her dress covers her in every movement: look from the front, the back and
both sides.

The recordings are not in the repository; on the Mint box they are in `~/little-forest-girl-trial`. From this folder, this cuts
the skip again, the same byte for byte (`make/motion/cut.mjs` lists each movement's recording and seconds):

```
T=~/little-forest-girl-trial
node make/motion/cut.mjs girl.vrm $T/recordings/child-bvh $T/downloads/sit-ground-idle.glb /tmp/cut skip
```

Its `run` and `walk` are the mended ones. `make/girl.sh` and `make/vrm.sh` make the girl
herself, in that trial folder on the Mint box; they are here as the record of how she was made, not to be run on her.
