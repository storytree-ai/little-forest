# Rabbits come after she plants, drink at her water, wander off when dry, and dig a burrow, 2026-12-19

For increment_e985f9b0dd70, from Mick's voice notes of 2026-12-17: "I would have expected the rabbits to walk in only
after you had started planting more plants" (voice.note_7ccc7b7adaee); "they don't need water ... otherwise they get
thirsty ... they don't even need a bar to show how much they've eaten" (voice.note_8f4ad0f2e12e); "once they're
generally happy they can make a little burrow where their home is at" (voice.note_7670b3f21c35); "the rabbits wander
off" (voice.note_a9ce9328cb56); and, on where they come in, "along any random side of the edge"
(voice.note_17664c9f21b4, ADR-0036 D1).

Captured on its branch, built and played on the box (Chrome headless through ANGLE), seed 7 at 1280x800, by
`node packages/tablet/seen-rabbits.ts docs/seen/rabbit-home`. Every check it makes passed.

| shot | what it shows |
| --- | --- |
| [none-at-start](rabbits-none-at-start.png) | a fresh forest a minute on: lush, and no rabbit, for she has planted nothing |
| [arriving](rabbits-arriving.png) | she tapped and the spirit planted; a pond is made; rabbits walk in out of the forest, one at the top edge and one at the right |
| [grazing](rabbits-grazing.png) | more have come and graze the glade |
| [drinking](rabbits-drinking.png), [close](rabbits-drinking-close.png) | thirsty rabbits at the pond, at its edge, nose down to the water |
| [burrow](rabbits-burrow.png), [close](rabbits-burrow-close.png) | a rabbit fed and watered a while dug a burrow, a hole in a mound of dug earth, and sits down in it at home |
| [wandering-off](rabbits-wandering-off.png) | the forest dries; a rabbit, thin and grey with an empty bowl over it, wanders off |
| [burrow-stays](rabbits-burrow-stays.png), [close](rabbits-burrow-stays-close.png) | every rabbit gone, none dead; the burrow stays in the cracked ground for rabbits that come again |

How it works (`packages/animals/src/rabbits.ts`, `edges.ts`; `packages/meadow/src/meadow.ts`):

- **Only after she plants.** No rabbit comes until she has planted 4 things that still grow (her own, not the flowers
  the forest seeds itself), and the glade's grass has then held lush for 4 seconds. A fresh forest is lush, so before
  this it drew rabbits at once.
- **From anywhere along the edge.** The edge is the rectangle just past what the fixed camera shows. Each rabbit walks
  in from a random spot on it (where pines stand, the nearest open ground) to somewhere in the glade. Leaving, it goes
  out by the nearest edge it can get to. The rabbits no longer use the gap; the bees still do, until their own
  increment (increment_534e8acdace5) moves them too.
- **Eating and drinking with no bars.** A rabbit gets thirsty a minute after it last drank, hops to her water and laps
  at its edge for 3 seconds, facing it. With no water to reach, it shows its thirst (thin, grey, slow, a drop of water
  in a thought bubble) for 10 seconds and wanders off; then no more come until there is water. Hunger is as before:
  an empty bowl, then off. Nothing shows how fed or watered a rabbit is but what it does.
- **Leaving, never dying.** When the forest dries the grass dies back and the rabbits go hungry and wander off.
- **The burrow.** A rabbit that has drunk, and has been in a glade well clear of hunger (lushness over 0.45, halfway
  between the leaving and arriving lines) and not thirsty for 45 seconds, makes a home: a burrow with room (3 to a
  burrow), or else it digs one, up to 3 in the glade. After each drink it goes home and sits in it for 5 seconds. The
  meadow keeps each burrow with a footprint, so nothing she plants or makes goes in it, and it stays until she starts
  over. It is low and soft: the rabbits go into it rather than round it.
