// Screenshots the stage renderer (render.ts) with headless Chrome, served by Vite, at the tablet's 1280x800.
import { mkdirSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";

import { chromium } from "playwright-core";
import { createServer } from "vite";

import { lineupShots, renderShots, type Layout } from "./shots.ts";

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
      ? lineupShots().map(({ query, file }) => ({ query, file: path.join(art, "reference", file) }))
      : renderShotsOf(art, request.id!).map(({ query, file }) => ({ query, file: path.join(art, "assets", request.id!, "renders", file) }));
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

function renderShotsOf(art: string, id: string): { query: string; file: string }[] {
  const { states, layout } = JSON.parse(readFileSync(path.join(art, "assets", id, "asset.json"), "utf8")) as { states: string[]; layout?: Layout };
  return renderShots(id, states, layout);
}
