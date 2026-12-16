import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SOUNDS, type SoundEntry } from "./sound.ts";

// The repository is public, so only sound whose licence lets its raw file be shared may be committed: CC0 (or CC-BY,
// credited). Every file is in the manifest with where it came from, who made it and its licence, even for CC0.
const folder = fileURLToPath(new URL("../sounds/", import.meta.url));
const manifest = JSON.parse(readFileSync(`${folder}manifest.json`, "utf8")) as { sounds: SoundEntry[] };
// Every audio file in the folder (its manifest and the script that makes them aside).
const AUDIO = /\.(mp3|ogg|opus|wav|flac|m4a|aac|webm)$/i;
const files = readdirSync(folder).filter((file) => AUDIO.test(file));
const LICENCES = ["CC0-1.0", "CC-BY-4.0", "CC-BY-3.0"];
// Sources whose terms forbid sharing the raw files (or are mostly non-commercial).
const FORBIDDEN = /pixabay|zapsplat|sonniss|bbcrewind|bbc\.co\.uk|remarc|xeno-canto/i;

test("3.2 every committed sound file is in the manifest, with its source, author and a CC0 or CC-BY licence", () => {
  assert.ok(files.length > 0, "sounds are committed");
  for (const file of files) {
    const entry = manifest.sounds.find((sound) => sound.file === file);
    assert.ok(entry, `${file} is in the manifest`);
    assert.ok(LICENCES.includes(entry.licence), `${file}: ${entry.licence} is CC0 or CC-BY`);
    if (entry.licence !== "CC0-1.0") assert.ok(entry.credit, `${file} is CC-BY, so it is credited`);
    assert.match(entry.source, /^https:\/\//, `${file} names where it came from`);
    assert.doesNotMatch(entry.source, FORBIDDEN, `${file} is from a source whose files may be shared`);
    assert.ok(entry.author.length > 0, `${file} names its author`);
  }
});

test("3.2 the manifest lists no file that is not committed, and every sound the game plays is one of them", () => {
  for (const entry of manifest.sounds) assert.ok(files.includes(entry.file), `${entry.file} is committed`);
  for (const [part, file] of Object.entries(SOUNDS)) assert.ok(files.includes(file), `${part} plays ${file}, which is committed`);
});

test("3.2 no sound file is committed anywhere else (save the recordings of the game playing them, in docs/seen and docs/captures)", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const stray = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => !/(^|\/)(node_modules|\.git|dist)\//.test(file) && !file.startsWith("docs/seen/") && !file.startsWith("docs/captures/") && AUDIO.test(file))
    .filter((file) => path.dirname(path.join(root, file)) !== path.resolve(folder));
  assert.deepEqual(stray, []);
});
