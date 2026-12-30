// The game's loading on a patchy connection: every file the first view waits for is asked for here, and tried again until it
// arrives. A try fails when the file is refused, answers with an error or a web page in its place (a hotspot's own), is
// cut off, cannot be read, or stops arriving. The pause before the next grows, and ends at once when the browser says it
// is online again. And the page is told how it all stands, to draw it.
import type { LoadFile } from "@little-forest/look-and-sound/files";

/** How the loading stands, of the files asked for so far (the script alone at first; the script then asks for the rest). */
export interface Standing {
  readonly files: number;
  readonly arrived: number;
  /** How much has come in, of whole files and part ones. It never goes back, though a file cut off starts afresh. */
  readonly bytes: number;
  /** How many files have failed and are being tried again. */
  readonly again: number;
  /** How many of those keep failing: three tries or more. */
  readonly failing: number;
}

export interface Loading {
  /** The file as `read` makes of it, once it has arrived and been read, however many tries that takes. */
  load: LoadFile;
  readonly standing: Standing;
  /** Tells how it stands, now and at every change, until the function it gives back is called. */
  watch(told: (standing: Standing) => void): () => void;
}

export interface LoadingOptions {
  get?: (url: string, init: RequestInit) => Promise<Response>;
  /** Where "online" is heard. */
  connection?: EventTarget;
  /** Told each time a file is not there (a 404), as when the page is older than the published build. */
  missing?: () => void;
  /** Silence is counted in ticks of this many milliseconds, not by the clock, so a page asleep in the background counts none. */
  tick?: number;
  /** How many silent ticks are a stall. Each stall in a row of the same file doubles its own, up to four times this. */
  patience?: number;
  /** The first pause between tries, and the longest, in milliseconds; each is double the last. */
  pause?: number;
  longestPause?: number;
}

const KEEPS_FAILING = 3;

export function createLoading({ get = (url, init) => fetch(url, init), connection = globalThis, missing, tick = 1000, patience = 10, pause = 1000, longestPause = 10_000 }: LoadingOptions = {}): Loading {
  let standing: Standing = { files: 0, arrived: 0, bytes: 0, again: 0, failing: 0 };
  const watching = new Set<(standing: Standing) => void>();
  const add = (change: Partial<Standing>): void => {
    const sum = { ...standing };
    for (const [part, more] of Object.entries(change) as [keyof Standing, number][]) sum[part] += more;
    standing = sum;
    for (const told of watching) told(standing);
  };

  // A file may be silent only because others have the connection, so its silence counts from when anything new last came
  // in, for any file. What a file cut off had already brought once is not new: one that is cut off for ever holds up no other.
  let ticks = 0;
  let heard = 0;
  const trying = new Set<() => void>();
  let ticking: ReturnType<typeof setInterval> | undefined;
  function listen(check: () => void): () => void {
    trying.add(check);
    ticking ??= setInterval(() => {
      ticks += 1;
      for (const each of [...trying]) each();
    }, tick);
    return () => {
      trying.delete(check);
      if (trying.size > 0) return;
      clearInterval(ticking);
      ticking = undefined;
    };
  }

  const rest = (ms: number): Promise<void> =>
    new Promise((done) => {
      const over = (): void => {
        clearTimeout(timer);
        connection.removeEventListener("online", over);
        done();
      };
      const timer = setTimeout(over, ms);
      connection.addEventListener("online", over);
    });

  const load: LoadFile = async (url, read) => {
    add({ files: 1 });
    // The most of it that has come in any one try.
    let most = 0;
    let stalls = 0;
    // The browser's own copy may be used (it can take a file cut off up where it left off), unless what came was wrong.
    let cache: RequestCache = "default";
    for (let failed = 0; ; ) {
      const stop = new AbortController();
      let last = ticks;
      let stalled = false;
      const leave = listen(() => {
        if (ticks - Math.max(last, heard) < patience * Math.min(4, 2 ** stalls)) return;
        stalled = true;
        stop.abort();
      });
      try {
        const response = await get(url, { cache, signal: stop.signal });
        cache = "reload";
        if (response.status === 404 || response.status === 410) missing?.();
        const type = response.headers.get("content-type") ?? "";
        if (!response.ok || type.startsWith("text/html")) {
          stop.abort();
          throw new Error(`${url} answered ${response.status} ${type}`);
        }
        last = ticks;
        const pieces: Uint8Array<ArrayBuffer>[] = [];
        let got = 0;
        cache = "default";
        for (const reader = response.body!.getReader(); ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          pieces.push(value);
          got += value.length;
          last = ticks;
          if (got <= most) continue;
          heard = ticks;
          add({ bytes: got - most });
          most = got;
        }
        leave();
        cache = "reload";
        const whole = new Uint8Array(got);
        let at = 0;
        for (const piece of pieces) {
          whole.set(piece, at);
          at += piece.length;
        }
        const made = await read(whole.buffer);
        add({ arrived: 1, again: failed > 0 ? -1 : 0, failing: failed >= KEEPS_FAILING ? -1 : 0 });
        return made;
      } catch (error) {
        console.warn(`${url} is tried again:`, stalled ? "it stopped arriving" : error);
        stalls = stalled ? stalls + 1 : 0;
        failed += 1;
        if (failed === 1) add({ again: 1 });
        if (failed === KEEPS_FAILING) add({ failing: 1 });
      } finally {
        leave();
      }
      await rest(Math.min(longestPause, pause * 2 ** (failed - 1)));
    }
  };

  return {
    load,
    get standing() {
      return standing;
    },
    watch(told) {
      watching.add(told);
      told(standing);
      return () => watching.delete(told);
    },
  };
}

declare global {
  interface Window {
    /** The loading, made by the page itself before the game's script has arrived (start.ts). */
    littleForestLoading?: Loading;
  }
}
