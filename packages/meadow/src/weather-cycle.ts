import { TICK_HZ } from "./clock.ts";

export type Weather = "clear" | "rain";
// What her one picture switch has chosen: the weather's own ways, or one weather kept on.
export type WeatherSetting = Weather | "auto";

// A forest opens in the sun, with its first rain some minutes later. After that, long sunny spells and short rains
// follow one another, drawn from the meadow's seeded random stream (ADR-0051 D9). The exact spacing is not a promise:
// these ranges only keep an hour varied and give the opening a quiet, dry start.
const FIRST_CLEAR = [150, 300] as const;
const CLEAR = [300, 600] as const;
const RAIN = [45, 90] as const;

export interface WeatherCycle {
  readonly weather: Weather;
  readonly setting: WeatherSetting;
  // One fixed meadow tick. True when natural weather turned; a held weather never turns.
  tick(): boolean;
  // Keep this weather on until release(). True if the sky changed.
  hold(weather: Weather): boolean;
  // Let weather come and go by itself again, starting with a natural spell of the weather now.
  release(): void;
}

export function createWeatherCycle(draw: () => number): WeatherCycle {
  let weather: Weather = "clear";
  let held = false;
  const spell = ([shortest, longest]: readonly [number, number]): number => Math.round((shortest + draw() * (longest - shortest)) * TICK_HZ);
  let left = spell(FIRST_CLEAR);
  const next = (): void => {
    left = spell(weather === "rain" ? RAIN : CLEAR);
  };

  return {
    get weather() {
      return weather;
    },
    get setting() {
      return held ? weather : "auto";
    },
    tick() {
      if (held || --left > 0) return false;
      weather = weather === "clear" ? "rain" : "clear";
      next();
      return true;
    },
    hold(nextWeather) {
      held = true;
      const changed = weather !== nextWeather;
      weather = nextWeather;
      return changed;
    },
    release() {
      held = false;
      next();
    },
  };
}
