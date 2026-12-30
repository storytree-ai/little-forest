// What the built page itself runs, written into index.html by the build (vite.config.ts): it fetches the game's one
// script as the game fetches its files (loading.ts), tried again until it arrives, and starts it. A script tag's own
// script is never tried again. The script is run from what arrived, not asked for a second time. The title (title.ts) shows how
// that goes meanwhile. Once the game is ready, the published page has the tablet keep a copy of it (keep.ts).
import { keepCopy, keepsCopy } from "./keep.ts";
import { createLoading } from "./loading.ts";
import { openTitle } from "./title.ts";
import { guardPage } from "./toddler-page.ts";

const scriptOf = (page: Document): string | undefined => page.querySelector<HTMLScriptElement>("script[data-src]")?.dataset.src;
const script = scriptOf(document)!;

// A page kept from before the last publish names files that are gone. When a file is not there, the page is looked at
// again, and opened afresh if it now names another script. One look at a time.
let looking = false;
async function look(): Promise<void> {
  if (looking) return;
  looking = true;
  try {
    const page = await fetch(location.href, { cache: "reload", signal: AbortSignal.timeout(20_000) });
    const now = page.ok ? scriptOf(new DOMParser().parseFromString(await page.text(), "text/html")) : undefined;
    if (now !== undefined && now !== script) location.reload();
  } catch {
    // Looked at again the next time the file is not there.
  } finally {
    looking = false;
  }
}

const loading = (window.littleForestLoading = createLoading({ missing: () => void look() }));
guardPage(window);
window.littleForestTitle = openTitle(loading);
const arrived = await loading.load(script, (file) => URL.createObjectURL(new Blob([file], { type: "text/javascript" })));
await import(/* @vite-ignore */ arrived);
if (keepsCopy(location) && "serviceWorker" in navigator) void keepCopy(navigator.serviceWorker);
