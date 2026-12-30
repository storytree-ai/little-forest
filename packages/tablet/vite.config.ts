import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { acceptedSources, type ArtRecord } from "@little-forest/look-and-sound/art-kinds";
import { build, defineConfig, type Plugin } from "vite";

// The built page starts the game itself (src/start.ts, written into it), in place of a script tag, which gives up for good
// when the script fails to arrive, and shows the title meanwhile. While developing, the page keeps its script tag.
function startsItself(): Plugin {
  return {
    name: "little-forest-starts-itself",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      async handler(page, { bundle }) {
        const entry = fileURLToPath(new URL("src/start.ts", import.meta.url));
        const built = await build({ configFile: false, logLevel: "silent", build: { write: false, target: "es2022", lib: { entry, formats: ["es"], fileName: "start" }, minify: true } });
        const code = (Array.isArray(built) ? built : [built]).flatMap((made) => ("output" in made ? made.output : [])).find((made) => made.type === "chunk")!.code;
        if (/<\/script/i.test(code)) throw new Error("the starter would end its own tag");
        const tag = /<script type="module"[^>]* src="([^"]+)"><\/script>/;
        if (!tag.test(page)) throw new Error("the page has no script to start");
        const waitedFor = firstViewModels();
        // How much the first view waits for in all, for the title's wreath: the script and every file but the sounds, which
        // come later, and the models the game does not draw. (game-opens.test.ts checks it against what comes.)
        let bytes = 0;
        for (const made of Object.values(bundle!)) {
          if (made.type === "chunk") bytes += Buffer.byteLength(made.code);
          else if (!made.fileName.endsWith(".mp3") && !made.originalFileNames.some((file) => /-(blender|sculta)\.glb$/.test(file) && !waitedFor.has(path.basename(file)))) bytes += Buffer.byteLength(made.source);
        }
        return page.replace(tag, (_, src: string) => `<script type="module" data-src="${src}" data-bytes="${bytes}">${code.trim()}</script>`);
      },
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
  plugins: [startsItself()],
  // The script is run from what the page fetched, so its files are found from the page, not from the script's own address.
  experimental: { renderBuiltUrl: (file, { hostType }) => (hostType === "js" ? { runtime: `new URL(${JSON.stringify(file)}, document.baseURI).href` } : { relative: true }) },
  // three.js is one chunk of about 190 KB gzipped (the research pass's figure); the game is built around it. It is all one
  // script, which start.ts fetches whole. No picture is written into it, however small: each is a file of its own, tried
  // again by itself.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, rolldownOptions: { output: { codeSplitting: false } } },
});
