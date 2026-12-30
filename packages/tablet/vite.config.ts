import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { acceptedSources, type ArtRecord } from "@little-forest/look-and-sound/art-kinds";
import { build, defineConfig, type Plugin, type Rolldown } from "vite";

import type { Kept } from "./src/keeper.ts";

// A script of the page's own, outside the game's one script, built into a piece of code.
async function builtAlone(file: string, format: "es" | "iife"): Promise<string> {
  const entry = fileURLToPath(new URL(file, import.meta.url));
  const built = await build({ configFile: false, logLevel: "silent", build: { write: false, target: "es2022", lib: { entry, formats: [format], name: "built", fileName: "built" }, minify: true } });
  return (Array.isArray(built) ? built : [built]).flatMap((made) => ("output" in made ? made.output : [])).find((made) => made.type === "chunk")!.code.trim();
}

// Whether the game asks for this file of the build: all but the models it does not draw.
const askedFor = (made: Rolldown.OutputAsset | Rolldown.OutputChunk, drawn: Set<string>): boolean =>
  made.type === "chunk" || !made.originalFileNames.some((file) => /-(blender|sculta)\.glb$/.test(file) && !drawn.has(path.basename(file)));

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
        const waitedFor = firstViewModels();
        // How much the first view waits for in all, for the title's wreath: the script and every file but the sounds, which
        // come later, and the models the game does not draw. (game-opens.test.ts checks it against what comes.)
        let bytes = 0;
        for (const made of Object.values(bundle!)) {
          if (made.type === "chunk") bytes += Buffer.byteLength(made.code);
          else if (!made.fileName.endsWith(".mp3") && askedFor(made, waitedFor)) bytes += Buffer.byteLength(made.source);
        }
        return page.replace(tag, (_, src: string) => `<script type="module" data-src="${src}" data-bytes="${bytes}">${code}</script>`);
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
      const names = Object.values(bundle).filter((made) => made.fileName !== "index.html" && askedFor(made, drawn)).map((made) => made.fileName).sort();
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
export default defineConfig({
  base: "./",
  plugins: [startsItself(), writesItsKeeper()],
  // The script is run from what the page fetched, so its files are found from the page, not from the script's own address.
  experimental: { renderBuiltUrl: (file, { hostType }) => (hostType === "js" ? { runtime: `new URL(${JSON.stringify(file)}, document.baseURI).href` } : { relative: true }) },
  // three.js is one chunk of about 190 KB gzipped (the research pass's figure); the game is built around it. It is all one
  // script, which start.ts fetches whole. No picture is written into it, however small: each is a file of its own, tried
  // again by itself.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, rolldownOptions: { output: { codeSplitting: false } } },
});
