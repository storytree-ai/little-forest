import { Color, DirectionalLight, HemisphereLight, type Scene } from "three";

// The forest's mood, as light: how the meadow is lit says how it is doing, without a word or a number. Balanced, it
// is lit as it always was, warm and bright; as it wobbles the light cools and dims and mutes the meadow's greens, as on
// a grey day; and when it has collapsed dusk falls, dim and blue but never dark, quiet rather than alarming. The
// forest's health is already smoothed, so the light never flickers with the meadow's noise.

// How much of the good light a health shows: all of it from MOOD_FULL up (a healthy forest's small ups and downs
// change nothing to see), none below MOOD_NONE, eased between.
export const MOOD_FULL = 0.9;
export const MOOD_NONE = 0.3;

// The stage's own lights, as buildMeadowStage sets them: the balanced forest's.
const WARM_SKY = new Color("#fff8e7");
const WARM_SKY_INTENSITY = 1.6;
const WARM_SUN = new Color("#fffbe8");
const WARM_SUN_INTENSITY = 1.8;
// A wobbling forest's: a cool, grey-mauve light that takes the shine off the greens.
const MUTED_SKY = new Color("#e4dde8");
const MUTED_SKY_INTENSITY = 1.25;
const MUTED_SUN = new Color("#e8e6ee");
const MUTED_SUN_INTENSITY = 1.35;
// Dusk over a collapsed meadow: a soft blue sky light and the last low orange of the sun.
const DUSK_SKY = new Color("#7d88d0");
const DUSK_SKY_INTENSITY = 0.85;
const DUSK_SUN = new Color("#ffc29a");
const DUSK_SUN_INTENSITY = 0.3;

// Under rain (ADR-0043 D3): the whole forest at once in a soft blue-grey light, whatever its mood, its sun behind the clouds.
const RAIN_SKY = new Color("#c3d3e6");
const RAIN_SKY_DIMS = 0.85;
const RAIN_SUN = new Color("#cfdcec");
const RAIN_SUN_DIMS = 0.45;

export interface Mood {
  readonly sky: Color;
  readonly skyIntensity: number;
  readonly sun: Color;
  readonly sunIntensity: number;
}

export function moodLevel(health: number): number {
  const t = Math.min(1, Math.max(0, (health - MOOD_NONE) / (MOOD_FULL - MOOD_NONE)));
  return t * t * (3 - 2 * t);
}

// The light for a forest of this health, with dusk fallen this far (0 to 1) over a collapsed meadow, under this much of a
// rainy sky (0 to 1).
export function forestMood(health: number, dusk: number, overcast = 0): Mood {
  const level = moodLevel(health);
  const mix = (muted: number, warm: number, night: number): number => (warm * level + muted * (1 - level)) * (1 - dusk) + night * dusk;
  return {
    sky: MUTED_SKY.clone().lerp(WARM_SKY, level).lerp(DUSK_SKY, dusk).lerp(RAIN_SKY, overcast * (1 - dusk)),
    skyIntensity: mix(MUTED_SKY_INTENSITY, WARM_SKY_INTENSITY, DUSK_SKY_INTENSITY) * (1 - (1 - RAIN_SKY_DIMS) * overcast),
    sun: MUTED_SUN.clone().lerp(WARM_SUN, level).lerp(DUSK_SUN, dusk).lerp(RAIN_SUN, overcast * (1 - dusk)),
    sunIntensity: mix(MUTED_SUN_INTENSITY, WARM_SUN_INTENSITY, DUSK_SUN_INTENSITY) * (1 - (1 - RAIN_SUN_DIMS) * overcast),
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
