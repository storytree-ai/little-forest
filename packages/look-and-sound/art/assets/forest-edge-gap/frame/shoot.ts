// Screenshots frame.ts with headless Chrome at the tablet's 1280x800, as the factory's render/shoot.ts does, into
// renders/: the framed meadow and a straight run, in each tool's version.
//   node packages/look-and-sound/art/assets/forest-edge-gap/frame/shoot.ts
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";
import { createServer } from "vite";

const folder = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const root = path.resolve(folder, "..", "..", "..");
const server = await createServer({ root, logLevel: "error", server: { port: 0, fs: { allow: [root] } } });
await server.listen();
const port = (server.httpServer!.address() as AddressInfo).port;
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  headless: true,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"],
});
try {
  for (const tool of ["blender", "sculta"]) {
    for (const view of ["frame", "run"]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/art/assets/forest-edge-gap/frame/index.html?view=${view}&tool=${tool}&t=1.3`);
      await page.waitForFunction(() => document.title.startsWith("ready"), null, { timeout: 30000 }).catch(() => {
        throw new Error(`${view} ${tool} never drew: ${errors.join("; ") || "no error reported"}`);
      });
      const file = path.join(folder, "renders", `forest-edge-gap-${tool}-${view}.png`);
      await page.screenshot({ path: file });
      await page.close();
      console.log(`rendered ${path.relative(process.cwd(), file)}`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
