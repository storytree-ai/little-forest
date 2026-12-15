// Measures the spike: each engine at each count, unthrottled and CPU-throttled through the
// DevTools protocol, in a tablet-sized viewport (1280x800 CSS px at 1.5x, the Galaxy Tab A9+
// class: 1920x1200 backing). Prints one JSON line per run and a table at the end.
// node run.mjs [--aa 0|1] [--dpr 1.5,1,0.75] [--engines canvas,pixi,three] [--counts 50:300,100:600] [--throttle 1,4,6] [--gpu egl|swiftshader]
// A count is animals:plants. --gpu egl draws on the box's GPU; swiftshader draws in software.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const engines = arg('engines', 'canvas,pixi,three').split(',');
const counts = arg('counts', '25:150,50:300,100:600,200:1200,400:2400').split(',').map((c) => c.split(':').map(Number));
const throttles = arg('throttle', '1,4,6').split(',').map(Number);
const gpu = arg('gpu', 'egl');
const measure = arg('measure', '8');
const dprs = arg('dpr', '').split(',').filter(Boolean);
// The EGL path, not Vulkan: under headless Vulkan, Canvas 2D drawImage draws nothing.
const flags = gpu === 'egl' ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl'] : [];

const server = await serve(0);
const base = `http://127.0.0.1:${server.address().port}/index.html`;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: flags });
const rows = [];
for (const throttle of throttles) {
  for (const engine of engines) {
    for (const [n, plants] of counts) for (const dpr of dprs.length ? dprs : [""]) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
      await page.goto(`${base}?engine=${engine}&animals=${n}&plants=${plants}${dpr ? `&dpr=${dpr}` : ''}${arg('aa', '') ? `&aa=${arg('aa', '')}` : ''}&warmup=2&measure=${measure}`);
      await page.waitForFunction(() => window.__result, null, { timeout: 120000 });
      const r = await page.evaluate(() => window.__result);
      const row = { gpu, throttle, ...r, renderer: await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        const e = gl && gl.getExtension('WEBGL_debug_renderer_info');
        return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown';
      }) };
      console.log(JSON.stringify(row));
      rows.push(row);
      await context.close();
    }
  }
}
await browser.close();
server.close();
console.log('\n| gpu | cpu throttle | engine | animals | plants | backing px | fps | frame p50 / p95 / p99 ms | frames > 33 ms | JS work mean / p95 ms |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  console.log(`| ${r.gpu} | ${r.throttle}x | ${r.engine} | ${r.animals} | ${r.plants} | ${r.canvas.join('x')} | ${r.fps} | ${r.frameMs.p50} / ${r.frameMs.p95} / ${r.frameMs.p99} | ${r.over33} of ${r.frames} | ${r.workMs.mean} / ${r.workMs.p95} |`);
}
