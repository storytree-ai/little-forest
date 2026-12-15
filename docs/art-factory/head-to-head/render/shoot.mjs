// Serves the render page with Vite and screenshots each tool's rabbit at game scale and close up.
// node shoot.mjs <playwright module path> <out dir>
import { fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = await import(process.argv[2]);
const { createServer } = await import(path.resolve(here, "../../../../packages/tablet/node_modules/vite/dist/node/index.js"));
const out = process.argv[3] ?? here;
const server = await createServer({ root: path.resolve(here, ".."), server: { port: 0, fs: { allow: [path.resolve(here, "../../../..")] } }, logLevel: "error",
  resolve: { alias: { three: path.resolve(here, "../../../../packages/look-and-sound/node_modules/three") } } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });
for (const tool of ["blender", "sculta"]) {
  for (const [label, cells] of [["game", 14], ["close", 2.2]]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    page.on("pageerror", (e) => console.error(tool, e.message));
    await page.goto(`http://127.0.0.1:${port}/render/index.html?tool=${tool}&cells=${cells}`);
    await page.waitForFunction(() => document.title.startsWith("ready"), null, { timeout: 30000 });
    console.log(await page.title(), label);
    await page.screenshot({ path: `${out}/rabbit-${tool}-${label}.png` });
    await page.close();
  }
}
await browser.close();
await server.close();
