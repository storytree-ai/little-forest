# Fewer flowers, which droop and die as their ground dries, 2026-12-24

For increment_201affa27b94 (ADR-0043 D5; Mick, voice.note_6bff9137f4b4: "The flowers are too frequent and annoying ... they
also don't die easily so you sometimes get a flower in the middle of a dessert").

Captured by `node packages/tablet/seen-flowers.ts docs/seen/fewer-flowers`, seed 7, at 1280x800 and at the tablet's size
(`-tablet`); only the pictures of what changed are kept. `before-meadow` is the same script's, on main before this.

| picture | what it shows |
|---|---|
| `before-meadow` | six minutes of an ordinary game before: 27 flowers within six cells of the middle |
| `flowers-7-meadow` | the same six minutes now: 16, with the bees and butterflies still come |
| `flowers-4-drooping-first` | left dry, a bloom keels over and starts to brown |
| `flowers-4-drooping-close` | half a minute on it hangs its head, faded: the flower asset's own wilted state, never drawn before |
| `flowers-4-drooping` | the patch as they start to go, five and a half minutes in with no rain |
| `flowers-5-recovered` | a quarter of a minute of rain, and they stand up again |
| `flowers-6-desert` | left dry for good, desert, with no flower in it at any time |

## The rate, and why

| | before | now |
|---|---|---|
| a flower opens in a lush cell (`FLOWER_RATE`) | 1/60 a second | 1/120 a second |
| nearest another flower, opening (`FLOWER_SPACING`) and seeded (`SEEDLING_SPACING`) | 1.8 and 1.1 cells | 2.4 and 1.4 cells |
| an unvisited bloom sets seed (`SEED_RATE`) | every 150 s | every 200 s |
| the most wild flowers near her (`WILD_MOST`) | 160 | 100 |

Measured in a simulated ordinary game (a greening every ten seconds for two minutes, then every thirty; a minute's rain in
every four), flowers within six cells of the middle:

- At six minutes, 25 to 37 before and 13 to 19 now (the same eight seeds).
- The first bee comes at 57 to 95 s (eight seeds). Before, it came at 54 to 65 s (three seeds). The first flower still opens
  at about 15 s.
- Bees still make a third more flowers (16 with them, 12 without; before, 32 and 23). Keeping flowers apart by one distance
  alone lost that: the flowers that open by themselves took all the room, and bees made 3% more. So the bees' seeds come up
  closer than flowers open by themselves.
- A patch of only four greenings, then nothing, gets its first bee in most forests but not all.

## The drought

A flower droops once its ground has gone without water for as long as turns the grass to straw (`DRY_AFTER`: four to seven
minutes, sooner on drier ground), and dies 75 seconds later (`THIRST`), before the ground cracks and at least a minute and a
half before any sand. Rain brings it back in seconds, and nothing thirsts for a minute after rain. Beside a standing pool none
droops. Bushes and trees are hardier, and wilt as they did, once the ground cracks.
