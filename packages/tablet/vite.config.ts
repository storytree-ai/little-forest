import { fileURLToPath } from "node:url";

import { build, defineConfig, type Plugin } from "vite";

// The built page starts the game itself (src/start.ts, written into it), in place of a script tag, which gives up for good
// when the script fails to arrive. While developing, the page keeps its script tag.
function startsItself(): Plugin {
  return {
    name: "little-forest-starts-itself",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      async handler(page) {
        const entry = fileURLToPath(new URL("src/start.ts", import.meta.url));
        const built = await build({ configFile: false, logLevel: "silent", build: { write: false, target: "es2022", lib: { entry, formats: ["es"], fileName: "start" }, minify: true } });
        const code = (Array.isArray(built) ? built : [built]).flatMap((made) => ("output" in made ? made.output : [])).find((made) => made.type === "chunk")!.code;
        if (/<\/script/i.test(code)) throw new Error("the starter would end its own tag");
        const tag = /<script type="module"[^>]* src="([^"]+)"><\/script>/;
        if (!tag.test(page)) throw new Error("the page has no script to start");
        return page.replace(tag, (_, src: string) => `<script type="module" data-src="${src}">${code.trim()}</script>`);
      },
    },
  };
}

// A relative base, so the same build runs from GitHub Pages' /little-forest/ sub-path and from anywhere else.
export default defineConfig({
  base: "./",
  plugins: [startsItself()],
  // The script is run from what the page fetched, so its files are found from the page, not from the script's own address.
  experimental: { renderBuiltUrl: (file, { hostType }) => (hostType === "js" ? { runtime: `new URL(${JSON.stringify(file)}, document.baseURI).href` } : { relative: true }) },
  // three.js is one chunk of about 190 KB gzipped (the research pass's figure); the game is built around it. It is all one
  // script, which start.ts fetches whole.
  build: { chunkSizeWarningLimit: 1200, rolldownOptions: { output: { codeSplitting: false } } },
});
