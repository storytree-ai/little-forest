// When each child of the eighth round's capture (capture-round-eight.ts) turns her weather switch, in seconds from when play is hers,
// and what she keeps on from then.
export interface WeatherTurn {
  at: number;
  keep: "rain" | "clear";
}

// The leaver's long rain, in minutes from when play is hers.
export const [RAIN_FROM, RAIN_TO] = [8, 28];

// A play of this many minutes: the sun kept on from the start, so no rain falls but what the play says. None for the roamer, who taps
// the switch by chance. `rand` is one chance between two ends.
export function weatherTurns(child: string, minutes: number, rand: (from: number, to: number) => number): WeatherTurn[] {
  if (child === "roamer") return [];
  const turns: WeatherTurn[] = [{ at: 0, keep: "clear" }];
  const keep = (at: number, weather: "rain" | "clear"): void => {
    if (turns.at(-1)!.keep !== weather) turns.push({ at, keep: weather });
  };
  // About a minute's rain in every four or five, the first after `first` seconds.
  const showers = (from: number, to: number, first: number): void => {
    for (let at = from + first; at < to; at += rand(180, 260)) {
      keep(at, "rain");
      at += rand(50, 75);
      if (at < to) keep(at, "clear");
    }
  };
  const end = minutes * 60;
  if (child === "stander") {
    keep(240, "rain");
    keep(300, "clear");
  } else if (child === "soaker") keep(20, "rain");
  else if (child === "switcher") showers(0, end, 20);
  else if (child === "leaver") {
    showers(0, RAIN_FROM * 60, 20);
    keep(RAIN_FROM * 60, "rain");
    keep(RAIN_TO * 60, "clear");
    showers(RAIN_TO * 60, end, rand(180, 260));
  } else throw new Error(`no child plays as ${child}`);
  return turns;
}
