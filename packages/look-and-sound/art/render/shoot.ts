// Screenshots the stage renderer (render.ts) with headless Chrome, served by Vite, at the tablet's 1280x800.
import { mkdirSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";

import { chromium } from "playwright-core";
import { createServer } from "vite";

// Each tool's version alone, then both side by side, then the drawn version beside the line-up.
const VERSION_VIEWS = ["close", "game", "silhouette", "herd", "hop"] as const;
const TOOLS = ["blender", "sculta"] as const;

export async function shoot(art: string, request: { id?: string; lineup: boolean }): Promise<void> {
  const root = path.dirname(art);
  const server = await createServer({ root, logLevel: "error", server: { port: 0, fs: { allow: [root] } } });
  await server.listen();
  const port = (server.httpServer!.address() as AddressInfo).port;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
    headless: true,
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"],
  });
  try {
    const shots: { query: string; file: string }[] = request.lineup
      ? [{ query: "view=lineup", file: path.join(art, "reference", "lineup.png") }]
      : [
          ...TOOLS.flatMap((tool) => VERSION_VIEWS.map((view) => ({ query: `view=${view}&id=${request.id}&tool=${tool}`, file: `${request.id}-${tool}-${view}.png` }))),
          ...["beside-close", "beside-game", "lineup"].map((view) => ({ query: `view=${view}&id=${request.id}`, file: `${request.id}-${view}.png` })),
        ].map(({ query, file }) => ({ query, file: path.join(art, "assets", request.id!, "renders", file) }));
    for (const { query, file } of shots) {
      mkdirSync(path.dirname(file), { recursive: true });
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/art/render/index.html?${query}&t=1.3`);
      await page.waitForFunction(() => document.title.startsWith("ready"), null, { timeout: 30000 }).catch(() => {
        throw new Error(`${query} never drew: ${errors.join("; ") || "no error reported"}`);
      });
      await page.screenshot({ path: file });
      await page.close();
      console.log(`rendered ${path.relative(process.cwd(), file)}`);
    }
  } finally {
    await browser.close();
    await server.close();
  }
}
