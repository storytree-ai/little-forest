// Makes the game's sound files from manifest.json: each is fetched from its source's public preview (Freesound's,
// CC0 like the sound), cut to its edit, folded to mono, filtered of what a child need not hear (rumble, hiss, the
// shrillest highs), and loudness-normalised: a loop to one steady level, with its end crossfaded into its start so it
// loops without a seam; a one-shot to one peak, fading out. Then a limiter caps every peak.
//
//   FFMPEG=/path/to/ffmpeg node packages/look-and-sound/sounds/make.ts [only.mp3 …]
//
// ffmpeg is not one of the game's dependencies (npm's ffmpeg-static gives one). Sources are cached in a temp folder.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface Edit {
  start: number;
  length: number;
  loop: boolean;
  filter: string;
}
interface Entry {
  file: string;
  preview: string;
  edit: Edit;
}

const ffmpeg = process.env.FFMPEG ?? "ffmpeg";
const folder = fileURLToPath(new URL(".", import.meta.url));
const { sounds } = JSON.parse(readFileSync(path.join(folder, "manifest.json"), "utf8")) as { sounds: Entry[] };
const only = process.argv.slice(2);
// A loop's steady level (RMS, dBFS); a one-shot's peak; every peak's ceiling; how long a loop's seam crossfades.
const LOOP_RMS = -26;
const ONCE_PEAK = -6;
const CEILING = 0.5;
const SEAM = 1.5;

// Runs ffmpeg, returning what it said (its measurements go to stderr).
const run = (args: string[]): string => {
  const done = spawnSync(ffmpeg, ["-hide_banner", "-nostats", ...args], { encoding: "utf8" });
  if (done.status !== 0) throw new Error(`ffmpeg failed: ${done.stderr}`);
  return done.stderr;
};

for (const { file, preview, edit } of sounds) {
  if (only.length > 0 && !only.includes(file)) continue;
  const source = path.join(tmpdir(), `little-forest-${path.basename(preview)}`);
  if (!existsSync(source)) writeFileSync(source, Buffer.from(await (await fetch(preview)).arrayBuffer()));
  const raw = path.join(tmpdir(), `little-forest-cut-${file}.wav`);
  const take = edit.loop ? edit.length + SEAM : edit.length;
  const cut = `atrim=start=${edit.start}:duration=${take},asetpts=PTS-STARTPTS,aresample=44100,pan=mono|c0=0.5*c0+0.5*c1,${edit.filter}`;
  const seam = edit.loop
    ? `;[c]asplit[a][b];[a]atrim=0:${edit.length},afade=t=in:d=${SEAM}:curve=qsin[head];[b]atrim=start=${edit.length},asetpts=PTS-STARTPTS,afade=t=out:d=${SEAM}:curve=qsin[tail];[head][tail]amix=inputs=2:duration=first:normalize=0[out]`
    : `;[c]afade=t=out:st=${Math.max(0, edit.length - 0.6)}:d=0.6[out]`;
  run(["-y", "-i", source, "-filter_complex", `[0:a]${cut}[c]${seam}`, "-map", "[out]", raw]);
  const stats = run(["-i", raw, "-af", "astats=measure_perchannel=none", "-f", "null", "-"]);
  const level = Number((edit.loop ? /RMS level dB: (-?[\d.]+)/ : /Peak level dB: (-?[\d.]+)/).exec(stats)?.[1]);
  const gain = (edit.loop ? LOOP_RMS : ONCE_PEAK) - level;
  run(["-y", "-i", raw, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=${CEILING}:level=false`, "-ac", "1", "-ar", "44100", "-b:a", "96k", path.join(folder, file)]);
  console.log(`${file}: ${edit.loop ? "loop" : "one-shot"}, ${edit.length} s, ${gain >= 0 ? "+" : ""}${gain.toFixed(1)} dB`);
}
