# Rabbits run from her at first, and learn to trust her, seen, 2026-12-28

increment_0537938a586f (ADR-0047 D4 to D7), from `node packages/tablet/seen-trust.ts docs/seen/trust`, on seed 7 at 1280x800
and at her tablet's size (`-tablet`). Six rabbits, one of them young, are set out in a green glade whose grass and water are
kept by hand. The game is run on a tick (a tenth of a second) and a frame at a time, and she walks by its own hands. Between
strips she stands on, unseen, till they trust her more. Taken on the change's own branch, cut from main at bcc068a.

| strip | what it shows |
|---|---|
| [wary](trust-1-wary.jpg), [tablet](trust-1-wary-tablet.jpg) | she walks up: each runs a little way as she comes near it, then stops, up tall, and watches her |
| [curious](trust-2-curious.jpg), [tablet](trust-2-curious-tablet.jpg) | she stands still, the first time: one creeps up, stops, and creeps in again, near her 5.7 s after she stopped |
| [sudden move](trust-2-sudden-move.jpg), [tablet](trust-2-sudden-move-tablet.jpg) | she walks on: it runs back, and watches; their trust is no less |
| [grazing near](trust-3-grazing-near.jpg), [tablet](trust-3-grazing-near-tablet.jpg) | trusting her a little, they come and graze round her |
| [trusting](trust-4-trusting.jpg), [tablet](trust-4-trusting-tablet.jpg) | they still start as she walks by; then one comes right up to her, and another |
| [bonded](trust-5-bonded.jpg), [tablet](trust-5-bonded-tablet.jpg), [the whole screen](trust-6-whole.jpg), [tablet](trust-6-whole-tablet.jpg) | none runs: she walks off, and where she stops they hop over and settle by her |

They have the poses they had before here: standing on back legs, sniffing, chin rubbing, flopping and the leap came after, and are seen
in [trust-poses](../trust-poses/README.md).

**To tune** is one table, `TRUST_STEPS` in `packages/animals/src/rabbits.ts`. Their trust is one number for them all: the
seconds she has stood still in the sun with a rabbit out within six cells of her. As set, they graze round her from 40 s of it, come right
up from 110 s, and are bonded from 220 s. The frame budget is in [docs/perf](../../perf/README.md).
