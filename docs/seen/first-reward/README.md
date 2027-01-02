# Leaving her be is soon rewarded, 2027-01-02

For increment_71870ff61f4c (ADR-0057 D4, D5; contract 2.10 of The forest spirit), from
`node packages/tablet/seen-first-reward.ts docs/seen/first-reward`, on seed 7. In each she is sent there with a real tap, a click or a
touch, and left: a picture every half second from the moment she stops, till her greening dance has begun. Every check passed.

| where | 1280x800 | tablet's size | the girl Mick locked (`?girl`), 1280x800 |
|---|---|---|---|
| at a flower, she smells it | [strip](at-a-flower.jpg) | [strip](at-a-flower-tablet.jpg) | [strip](at-a-flower-girl.jpg) |
| by the water, she trails her fingers | [strip](by-the-water.jpg) | [strip](by-the-water-tablet.jpg) | [strip](by-the-water-girl.jpg) |
| by a rabbit that trusts her, she holds out a hand | [strip](by-a-rabbit.jpg) | [strip](by-a-rabbit-tablet.jpg) | [strip](by-a-rabbit-girl.jpg) |
| on open ground, she plays | [strip](on-open-ground.jpg) | [strip](on-open-ground-tablet.jpg) | [strip](on-open-ground-girl.jpg) |

Before the flower's pictures she was tapped about it four times, each just before a reward was due: none came, and the flower was as it was.

**To tune,** in `packages/hands/src/idles.ts`: `REWARD_AFTER`, 2 seconds from when she stops, and `REWARD_FOR`, 5 seconds. Her greening
dance follows at once, so it now comes 7 seconds after she stops, not 4; cut in at 4, it would end the reward as she bends down.

**Gaps, where no movement she has quite fits** (none was drawn, ADR-0059):

- A finger on a bloom brings her to just behind the flower. The flat girl can only bend to one side, so she bends past it. The new girl bends to it.
- On a sloping bank the fingers of both stop short of the water as it is drawn.
- On open ground she has only the play she had: hops for the flat girl, a twirl and a jump for the new one, whose last cheer does not fit in 5 seconds.
- A rabbit that does not trust her yet runs off as she comes, so early on there is seldom one to hold a hand out to.
