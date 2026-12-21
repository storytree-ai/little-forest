# Rabbits sleep: down into their burrows out of sight, and back up, 2026-12-22

For increment_e87f11ce4e18, from Mick's voice note of 2026-12-21: "they should add proper sleep. Uh, requirements and
cycles. And the burrows, um, they don't really disappear into the burrow. um, like an actual rabbit is. It seems like
they just sit on it." (voice.note_b67976f611d0; ADR-0039 D5).

Captured on its branch, built and played on the box (Chrome headless through ANGLE), seed 7 at 1280x800 and at the
tablet's 1.5 device pixel ratio, by `node packages/tablet/seen-rabbits.ts docs/seen/rabbit-sleep`. Every one of its 80
checks passed (40 at each size).

The new moments, each shot against the same held frame with the rabbits hidden (burrows kept):

| shot | what it shows |
| --- | --- |
| [going-down](rabbits-going-down.png), [close](rabbits-going-down-close.png), [tablet](rabbits-going-down-close-tablet.png) | a rabbit at its burrow, half way down into the hole |
| [asleep](rabbits-asleep.png), [close](rabbits-asleep-close.png), [tablet](rabbits-asleep-close-tablet.png) | the same burrow while a rabbit sleeps down it: just the hole, nothing drawn there (0 pixels differ with rabbits hidden) |
| [back-up](rabbits-back-up.png), [close](rabbits-back-up-close.png), [tablet](rabbits-back-up-close-tablet.png) | that rabbit back up out of it, grazing beside it |

The script's other moments, the round-three rabbit story (arriving, grazing, drinking, digging the burrow, wandering off
in a drought, the burrow staying), all still passed; their shots are not kept again here (see `docs/seen/rabbit-home`).

How it works (`packages/animals/src/rabbits.ts`, `packages/look-and-sound/src/rabbits.ts`):

- **A sleep need and a rhythm.** Each rabbit counts the seconds since it last slept (`awake`). There is no day and night:
  each rabbit grows sleepy after about 90 s awake, its own rhythm a little sooner or later (72 to 108 s), and comes in
  part way through it, so they do not all sleep at once. Sleepy, between mouthfuls (or after a drink), it goes home and
  sleeps 20 s; sleeping meets the need.
- **Down out of sight, and back up.** At its burrow, resting after a drink or asleep, a rabbit sinks into the hole over
  0.8 s (`under` 0 to 1), is not drawn at all while it is down, and rises back out over 0.8 s at the end. It never sits
  on top of the burrow.
- **No burrow yet.** A sleepy rabbit with no home moves into a burrow with room if there is one; with none, it naps
  where it is, curled low, in sight.
