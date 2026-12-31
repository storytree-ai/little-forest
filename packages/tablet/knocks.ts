// Whether a recording of the forest (seen-quiet.ts) holds anything that knocks, chops or bangs (ADR-0051 D4): how often its loudness
// leaps, by 6 dB or more within a twentieth of a second, to above -60 dBFS. The forest before it went quiet leapt some 600 to 750 times in ten
// minutes, the likeliest being the rabbits' munching (docs/seen/quiet/README.md). No one here can listen, so this is a reading, not an ear.
//
//   node packages/tablet/knocks.ts <recording.webm> [more recordings]
import { readFileSync } from "node:fs";
import path from "node:path";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const recordings = process.argv.slice(2);
if (recordings.length === 0) throw new Error("name a recording");
const browser = await openChrome("/usr/bin/google-chrome");
const page = await browser.newPage();
for (const recording of recordings) {
  const reading = await page.evaluate(async (data) => {
    const sound = await new OfflineAudioContext(1, 48_000, 48_000).decodeAudioData(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer);
    const channels = Array.from({ length: sound.numberOfChannels }, (_, k) => sound.getChannelData(k));
    // Its loudness each hundredth of a second, in dBFS.
    const wide = sound.sampleRate / 100;
    const levels = Array.from({ length: Math.floor(sound.length / wide) }, (_, k) => {
      let sum = 0;
      for (const channel of channels) for (let at = k * wide; at < (k + 1) * wide; at += 1) sum += channel[at]! ** 2;
      return 10 * Math.log10(sum / wide / channels.length + 1e-12);
    });
    const FLOOR = -60;
    const minutes = Array<number>(Math.ceil(levels.length / 6000)).fill(0);
    let last = -Infinity;
    for (let k = 5; k < levels.length; k += 1) {
      if (levels[k]! <= FLOOR || levels[k]! - Math.max(levels[k - 5]!, FLOOR) < 6 || k - last <= 10) continue;
      last = k;
      minutes[Math.floor(k / 6000)]! += 1;
    }
    return { seconds: Math.round(levels.length / 100), loudestDb: Math.round(Math.max(...levels) * 10) / 10, leaps: minutes.reduce((sum, count) => sum + count, 0), eachMinute: minutes.join(" ") };
  }, readFileSync(recording).toString("base64"));
  console.log(`${path.basename(recording)}: ${reading.leaps} leaps in ${reading.seconds} s (each minute: ${reading.eachMinute}); at its loudest ${reading.loudestDb} dBFS`);
}
await browser.close();
