# Foxes do not hunt close to her, and grow to like her, seen, 2026-12-31

increment_24fb9625cc7f (ADR-0052 D6; contracts 4.10 to 4.13), from `node packages/tablet/seen-foxes-near-her.ts docs/seen/foxes-near-her`, on
seed 7 at 1280x800, at her tablet's size (`-tablet`) and three times nearer (`-close`). Rabbits are brought in round her and the first fox's
scene goes by undrawn; then the game is run on a frame at a time, the foxes' fondness set on to the next step between strips.

| strip | what it shows |
|---|---|
| [shooed](foxes-near-her-1-shooed.jpg), [tablet](foxes-near-her-1-shooed-tablet.jpg), [close](foxes-near-her-1-shooed-close.jpg) | a fox tries for a rabbit near her: the rabbits are round her, it stops as she sees it, she runs at it, and it runs home to its den with nothing |
| [looks on](foxes-near-her-2-looks-on.jpg), [tablet](foxes-near-her-2-looks-on-tablet.jpg), [close](foxes-near-her-2-looks-on-close.jpg), [the whole screen](foxes-near-her-screen-2-looks-on.jpg) | wary of her, one comes and sits well off, and the rabbits near her gather round her |
| [sits nearer](foxes-near-her-3-sits-nearer.jpg), [tablet](foxes-near-her-3-sits-nearer-tablet.jpg), [close](foxes-near-her-3-sits-nearer-close.jpg), [the whole screen](foxes-near-her-screen-3-sits-nearer.jpg) | used to her, it sits nearer, and the rabbits graze on |
| [sits by her](foxes-near-her-4-sits-by-her.jpg), [tablet](foxes-near-her-4-sits-by-her-tablet.jpg), [close](foxes-near-her-4-sits-by-her-close.jpg), [the whole screen](foxes-near-her-screen-4-sits-by-her.jpg) | fond of her, it sits close by her |

She, the fox and the rabbits use only movements they had already (ADR-0059): she runs at the fox as she runs after a rabbit in play.

What an hour of it comes to is `pnpm balance "foxes and rabbits, and her safe space"`.

**To tune**: `SAFE_WITHIN`, `TRIES_EVERY` and `FOX_FOND_STEPS` in `packages/animals/src/foxes.ts`, and `GATHERS_WITHIN` in `rabbits.ts`.
