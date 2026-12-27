// The one way a script here opens Chrome to take pictures: on the graphics card.
import { chromium, type Browser } from "playwright-core";

import { drawsInSoftware, holdSteady } from "./shots.ts";

/** Headless Chrome drawing WebGL on the graphics card, with any more flags a script wants. It refuses one that draws
 * through OpenGL (holdSteady), and says so when there is no card to draw on: the pictures are right, but slow. */
export async function openChrome(chrome: string, more: string[] = []): Promise<Browser> {
  const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
    // Vulkan by name: left to choose, Chrome draws in software on the Mint box. Never OpenGL (gl, gl-egl): see holdSteady.
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan", ...more],
  });
  try {
    const renderer = await rendererOf(browser);
    holdSteady(renderer);
    if (drawsInSoftware(renderer)) console.warn(`Chrome is drawing in software, not on a graphics card, so this will be slow: ${renderer}`);
  } catch (error) {
    await browser.close();
    throw error;
  }
  return browser;
}

// What the browser draws WebGL with, by name.
async function rendererOf(browser: Browser): Promise<string> {
  const page = await browser.newPage();
  const name = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : undefined;
  });
  await page.close();
  if (name === undefined) throw new Error("Chrome has no WebGL to draw with");
  return name;
}
