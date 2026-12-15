// Screenshots each engine at one count, to check the spike draws what it measures.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
// node shot.mjs <animals> <plants> <out dir>
const n = +(process.argv[2] || 50);
const plants = +(process.argv[3] || 300);
const out = process.argv[4] || '.';
const server = await serve(0);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl'] });
for (const engine of ['canvas', 'pixi', 'three']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?engine=${engine}&animals=${n}&plants=${plants}`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${engine}-${n}-${plants}.png` });
  await page.close();
}
await browser.close();
server.close();
