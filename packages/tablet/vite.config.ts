import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { acceptedSources, type ArtRecord } from "@little-forest/look-and-sound/art-kinds";
import { build, type BuildEnvironmentOptions, defineConfig, type Plugin, type Rolldown, type UserConfig } from "vite";

import type { Kept } from "./src/keeper.ts";

// A script of the page's own, outside the game's one script, built into a piece of code.
async function builtAlone(file: string, format: "es" | "iife"): Promise<string> {
  const entry = fileURLToPath(new URL(file, import.meta.url));
  const made = await builtApart({ build: { target: "es2022", lib: { entry, formats: [format], name: "built", fileName: "built" }, minify: true } });
  return made.find((file) => file.type === "chunk")!.code.trim();
}

// What a build of its own makes, written nowhere.
async function builtApart(config: UserConfig): Promise<(Rolldown.OutputAsset | Rolldown.OutputChunk)[]> {
  const built = await build({ configFile: false, logLevel: "silent", ...config, build: { ...config.build, write: false } });
  return (Array.isArray(built) ? built : [built]).flatMap((made) => ("output" in made ? made.output : []));
}

// Whether the game asks for this file of the build: all but the models it does not draw.
const askedFor = (made: Rolldown.OutputAsset | Rolldown.OutputChunk, drawn: Set<string>): boolean =>
  made.type === "chunk" || !made.originalFileNames.some((file) => /-(blender|sculta)\.glb$/.test(file) && !drawn.has(path.basename(file)));

// How much the first view waits for in all, for the title's wreath: the script and every file but the sounds, which
// come later, and the models the game does not draw. (game-opens.test.ts checks it against what comes.)
function waitedFor(files: readonly (Rolldown.OutputAsset | Rolldown.OutputChunk)[]): number {
  const drawn = firstViewModels();
  return files
    .filter((made) => !made.fileName.endsWith(".mp3") && askedFor(made, drawn))
    .reduce((bytes, made) => bytes + Buffer.byteLength(made.type === "chunk" ? made.code : made.source), 0);
}

// The game once more, as a second script with the girl Mick locked in it, for a parent who opens the page with ?girl
// (src/girl-switch.ts). A whole one: the script runs from what was fetched, so it can share no code with another. What is hers alone
// is written beside the rest, and is no part of what the page waits for or the tablet keeps.
const hers = { files: new Set<string>(), src: "", bytes: 0 };
function buildsTheGirl(): Plugin {
  return {
    name: "little-forest-builds-the-girl",
    apply: "build",
    generateBundle: {
      order: "pre",
      async handler(_, bundle) {
        hers.files.clear();
        const input = fileURLToPath(new URL("src/main.ts", import.meta.url));
        const made = await builtApart({ ...shared, root: fileURLToPath(new URL(".", import.meta.url)), define: { WITH_GIRL: "true" }, build: { ...output, rolldownOptions: { input, output: { codeSplitting: false, entryFileNames: "assets/with-girl-[hash].js" } } } });
        hers.src = `./${made.find((file) => file.type === "chunk")!.fileName}`;
        hers.bytes = waitedFor(made);
        for (const file of made) {
          if (file.fileName in bundle) continue;
          hers.files.add(file.fileName);
          this.emitFile({ type: "asset", fileName: file.fileName, source: file.type === "chunk" ? file.code : file.source });
        }
      },
    },
  };
}

// The built page starts the game itself (src/start.ts, written into it), in place of a script tag, which gives up for good
// when the script fails to arrive, and shows the title meanwhile. While developing, the page keeps its script tag.
function startsItself(): Plugin {
  return {
    name: "little-forest-starts-itself",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      async handler(page, { bundle }) {
        const code = await builtAlone("src/start.ts", "es");
        if (/<\/script/i.test(code)) throw new Error("the starter would end its own tag");
        const tag = /<script type="module"[^>]* src="([^"]+)"><\/script>/;
        if (!tag.test(page)) throw new Error("the page has no script to start");
        const bytes = waitedFor(Object.values(bundle!).filter(({ fileName }) => !hers.files.has(fileName)));
        return page.replace(tag, (_, src: string) => `<script type="module" data-src="${src}" data-bytes="${bytes}" data-girl-src="${hers.src}" data-girl-bytes="${hers.bytes}">${code}</script>`);
      },
    },
  };
}

// Writes the keeper (src/keeper.ts) beside the page, with the page and the hash of every file the game asks for inside: what
// the tablet keeps of this version.
function writesItsKeeper(): Plugin {
  return {
    name: "little-forest-writes-its-keeper",
    apply: "build",
    async writeBundle({ dir }, bundle) {
      const drawn = firstViewModels();
      const read = (file: string): Buffer => readFileSync(path.join(dir!, file));
      const hash = (of: string | Buffer): string => createHash("sha256").update(of).digest("hex");
      const names = Object.values(bundle).filter((made) => made.fileName !== "index.html" && !hers.files.has(made.fileName) && askedFor(made, drawn)).map((made) => made.fileName).sort();
      const page = read("index.html").toString();
      const files = Object.fromEntries(names.map((file) => [file, hash(read(file))]));
      const kept: Kept = { page, files, version: hash(JSON.stringify([page, files])).slice(0, 16) };
      writeFileSync(path.join(dir!, "keeper.js"), `const KEPT = ${JSON.stringify(kept)};\n${await builtAlone("src/keeper.ts", "iife")}\n`);
    },
  };
}

// The files of the models the game draws, one version of each of the art factory's assets.
function firstViewModels(): Set<string> {
  const assets = fileURLToPath(new URL("../look-and-sound/art/assets/", import.meta.url));
  const folders = readdirSync(assets).filter((name) => existsSync(path.join(assets, name, "asset.json")));
  const records = Object.fromEntries(folders.map((name) => [`${name}/asset.json`, JSON.parse(readFileSync(path.join(assets, name, "asset.json"), "utf8")) as ArtRecord]));
  const models = Object.fromEntries(folders.flatMap((name) => readdirSync(path.join(assets, name)).filter((file) => file.endsWith(".glb")).map((file) => [`${name}/${file}`, file])));
  return new Set(acceptedSources(records, models).map(({ url }) => url));
}

// A relative base, so the same build runs from GitHub Pages' /little-forest/ sub-path and from anywhere else.
const shared: UserConfig = {
  base: "./",
  // The script is run from what the page fetched, so its files are found from the page, not from the script's own address.
  experimental: { renderBuiltUrl: (file, { hostType }) => (hostType === "js" ? { runtime: `new URL(${JSON.stringify(file)}, document.baseURI).href` } : { relative: true }) },
};

// three.js is one chunk of about 190 KB gzipped (the research pass's figure); the game is built around it. It is all one
// script, which start.ts fetches whole. No picture is written into it, however small: each is a file of its own, tried
// again by itself.
const output: BuildEnvironmentOptions = { assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 };

export default defineConfig(({ command }) => ({
  ...shared,
  plugins: [buildsTheGirl(), startsItself(), writesItsKeeper()],
  // While developing, the one script has her, and fetches her only when asked.
  define: { WITH_GIRL: JSON.stringify(command === "serve") },
  build: { ...output, rolldownOptions: { output: { codeSplitting: false } } },
}));
