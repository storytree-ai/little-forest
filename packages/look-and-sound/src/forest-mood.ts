import { Color, DirectionalLight, HemisphereLight, type Scene } from "three";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAWN_SECONDS, DAY_SECONDS, DUSK_SECONDS, type TimeOfDay, timeOfDay } from "@little-forest/meadow/day";

// The forest's mood, as light: how the meadow is lit says how it is doing and what time of day it is, without a word or a
// number. The time of day is told by the light's colour (ADR-0044 D6): clear by day, golden at dusk, a clear bright blue by
// night, rosy at dawn. Health is told by how much colour there is: as the forest wobbles, at any hour, its light goes grey
// and dims and mutes the meadow's greens; and when it has collapsed an ashen hush falls over it, the same whatever the
// hour, dim but never dark, quiet rather than alarming. So a golden or a blue forest is a well one. The forest's health is
// already smoothed, so the light never flickers with the meadow's noise.

// How much of the good light a health shows: all of it from MOOD_FULL up (a healthy forest's small ups and downs
// change nothing to see), none below MOOD_NONE, eased between.
export const MOOD_FULL = 0.9;
export const MOOD_NONE = 0.3;

// The stage's own lights, as buildMeadowStage sets them: the balanced forest's by day.
const WARM_SKY = new Color("#fff8e7");
const WARM_SKY_INTENSITY = 1.6;
const WARM_SUN = new Color("#fffbe8");
const WARM_SUN_INTENSITY = 1.8;
// A wobbling forest's by day: a cool, grey-mauve light that takes the shine off the greens.
const MUTED_SKY = new Color("#e4dde8");
const MUTED_SKY_INTENSITY = 1.25;
const MUTED_SUN = new Color("#e8e6ee");
const MUTED_SUN_INTENSITY = 1.35;
// How much of the hour's own colour is left in a wobbling forest's light.
const MUTED_KEEPS = 0.2;
// The hush over a collapsed meadow: ash, with next to no colour in it.
const ASH_SKY = new Color("#c0bcc8");
const ASH_SKY_INTENSITY = 0.92;
const ASH_SUN = new Color("#d8d2d4");
const ASH_SUN_INTENSITY = 0.35;

// Under rain (ADR-0043 D3): the whole forest at once in a soft blue-grey light, whatever its mood, its sun behind the clouds.
const RAIN_SKY = new Color("#c3d3e6");
const RAIN_SKY_DIMS = 0.85;
const RAIN_SUN = new Color("#cfdcec");
const RAIN_SUN_DIMS = 0.45;

// In the burst of sunshine as the rain stops, for a few seconds: warmer and brighter, at any hour and in any mood.
const SHINE = new Color("#ffe3a0");
const SHINE_WARMS = 0.35;
const [SHINE_LIFTS_SKY, SHINE_LIFTS_SUN] = [0.1, 0.3];

// How far the rain's grey takes the hour's own colour out of the light, by day and by night: some always shows through.
const RAIN_GREYS = 0.75;
const RAIN_GREYS_NIGHT = 0.4;

export interface Mood {
  readonly sky: Color;
  readonly skyIntensity: number;
  readonly sun: Color;
  readonly sunIntensity: number;
}

// The balanced forest's light round the day, at seconds since the morning began, eased from each to the next. Night's is
// moonlight, bright enough to find her by (ADR-0048 D1): calm, never frightening.
const lit = (at: number, sky: string, skyIntensity: number, sun: string, sunIntensity: number) => ({ at, sky: new Color(sky), skyIntensity, sun: new Color(sun), sunIntensity });
const byDay = (at: number) => ({ at, sky: WARM_SKY, skyIntensity: WARM_SKY_INTENSITY, sun: WARM_SUN, sunIntensity: WARM_SUN_INTENSITY });
const byNight = (at: number) => lit(at, "#a3baff", 1.65, "#c6d3ff", 0.95);
const morning = (at: number) => lit(at, "#fff0d8", 1.5, "#ffe6b8", 1.65);
const dusk = (through: number): number => DAY_SECONDS + through * DUSK_SECONDS;
// The dark is short, so that it never feels like waiting: it begins to fall this long before full night, in seconds, and has lifted this long after it.
const DARK_FALLS = 12;
const DARK_LIFTS = 6;
const HOURS: ReadonlyArray<Mood & { readonly at: number }> = [
  morning(0),
  byDay(DAY_SECONDS / 6),
  byDay(DAY_SECONDS),
  lit(dusk(0.3), "#ffdfae", 1.5, "#ffbf70", 1.7),
  lit(dusk(1) - 20, "#ffd0a6", 1.35, "#ffa968", 1.55),
  lit(dusk(1) - 9, "#d9b0d8", 1.25, "#ffab8c", 1.1),
  byNight(dusk(1)),
  byNight(CYCLE_SECONDS - DAWN_SECONDS),
  lit(CYCLE_SECONDS - DAWN_SECONDS / 2, "#ffd0d0", 1.35, "#ffc79a", 1.3),
  morning(CYCLE_SECONDS),
];
export const NOON: TimeOfDay = timeOfDay((DAY_SECONDS / 2) * TICK_HZ);

const ease = (t: number): number => t * t * (3 - 2 * t);

function hourLight({ seconds }: TimeOfDay): Mood {
  const next = Math.max(1, HOURS.findIndex(({ at }) => at > seconds));
  const [from, to] = [HOURS[next - 1]!, HOURS[next]!];
  const t = ease((seconds - from.at) / (to.at - from.at));
  return {
    sky: from.sky.clone().lerp(to.sky, t),
    skyIntensity: from.skyIntensity + (to.skyIntensity - from.skyIntensity) * t,
    sun: from.sun.clone().lerp(to.sun, t),
    sunIntensity: from.sunIntensity + (to.sunIntensity - from.sunIntensity) * t,
  };
}

// The muted light of a wobbling forest at an hour lit in this colour: as much darker than by day as the hour is.
const strength = ({ r, g, b }: Color): number => r + g + b;
const muted = (colour: Color, hour: Color, noon: Color): Color => colour.clone().multiplyScalar(strength(hour) / strength(noon)).lerp(hour, MUTED_KEEPS);

// How far night has fallen: 0 by day and through the golden dusk, 1 all night, gone early in the dawn.
export function nightfall({ phase, through }: TimeOfDay): number {
  if (phase === "night") return 1;
  if (phase === "dusk") return ease(Math.max(0, 1 - ((1 - through) * DUSK_SECONDS) / DARK_FALLS));
  return phase === "dawn" ? ease(Math.max(0, 1 - (through * DAWN_SECONDS) / DARK_LIFTS)) : 0;
}

export function moodLevel(health: number): number {
  return ease(Math.min(1, Math.max(0, (health - MOOD_NONE) / (MOOD_FULL - MOOD_NONE))));
}

// The light for a forest of this health, with the hush fallen this far (0 to 1) over a collapsed meadow, under this much of a
// rainy sky (0 to 1), at this time of day, in this much of a burst of sunshine (0 to 1).
export function forestMood(health: number, hush: number, overcast = 0, time: TimeOfDay = NOON, sunshine = 0): Mood {
  const level = moodLevel(health);
  const hour = hourLight(time);
  const mix = (well: number, share: number, ash: number): number => well * (share + (1 - share) * level) * (1 - hush) + ash * hush;
  const grey = overcast * (1 - hush) * (RAIN_GREYS + (RAIN_GREYS_NIGHT - RAIN_GREYS) * nightfall(time));
  return {
    sky: muted(MUTED_SKY, hour.sky, WARM_SKY).lerp(hour.sky, level).lerp(ASH_SKY, hush).lerp(RAIN_SKY, grey).lerp(SHINE, SHINE_WARMS * sunshine),
    skyIntensity: mix(hour.skyIntensity, MUTED_SKY_INTENSITY / WARM_SKY_INTENSITY, ASH_SKY_INTENSITY) * (1 - (1 - RAIN_SKY_DIMS) * overcast) * (1 + SHINE_LIFTS_SKY * sunshine),
    sun: muted(MUTED_SUN, hour.sun, WARM_SUN).lerp(hour.sun, level).lerp(ASH_SUN, hush).lerp(RAIN_SUN, grey).lerp(SHINE, SHINE_WARMS * sunshine),
    sunIntensity: mix(hour.sunIntensity, MUTED_SUN_INTENSITY / WARM_SUN_INTENSITY, ASH_SUN_INTENSITY) * (1 - (1 - RAIN_SUN_DIMS) * overcast) * (1 + SHINE_LIFTS_SUN * sunshine),
  };
}

// Lights the stage's scene in a mood: its sky light and its sun.
export function applyMood(scene: Scene, mood: Mood): void {
  for (const light of scene.children) {
    if (light instanceof HemisphereLight) {
      light.color.copy(mood.sky);
      light.intensity = mood.skyIntensity;
    } else if (light instanceof DirectionalLight) {
      light.color.copy(mood.sun);
      light.intensity = mood.sunIntensity;
    }
  }
}
