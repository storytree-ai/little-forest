// Has the browser keep a copy of the published game on the tablet, once the game has loaded, so that it opens from the copy
// afterwards, connection or not (keeper.ts, the worker that does the keeping: contract_b1fc30231000, contract_41dc5a170c9b).
// It asks her nothing and shows nothing.

/** Whether this opening may make a copy or run from one: only the published game as she opens it. A game on this
 * computer, and any address with a query, is a check or a measurement (contract_b63bc79af159). */
export const keepsCopy = ({ hostname, search }: { hostname: string; search: string }): boolean => search === "" && !["localhost", "127.0.0.1", "[::1]"].includes(hostname);

const PAUSE = 30_000;
const LONGEST_PAUSE = 600_000;
/** Between asking a whole new version to take over and asking it again. */
const ASK_AGAIN = 1000;
/** Said to a keeper that is whole and still waits: take over now. */
export const TAKE_OVER = "take over";

/** Keeps the published version, whole, for the next opening. One that is cut off is taken up again, after a pause or when the
 * connection comes back; what had arrived of it is not fetched again. */
export async function keepCopy(workers: ServiceWorkerContainer): Promise<void> {
  for (let pause = PAUSE; ; pause = Math.min(LONGEST_PAUSE, pause * 2)) {
    try {
      const its = await workers.register("./keeper.js", { updateViaCache: "none" });
      if (its.active !== null) await its.update();
      if (its.installing === null || (await arrives(its.installing))) return await takesOver(its);
    } catch {
      // No connection, or the host has no answer: tried again below.
    }
    await rest(pause);
  }
}

// A new keeper asks to take over as soon as it is whole, but Chrome sometimes misses that the one before it has nothing left to
// do, and the new one then waits for minutes, past the next opening. Asked again, it takes over.
async function takesOver(its: ServiceWorkerRegistration): Promise<void> {
  for (await rest(ASK_AGAIN); its.waiting !== null; await rest(ASK_AGAIN)) its.waiting.postMessage(TAKE_OVER);
}

const arrives = (keeper: ServiceWorker): Promise<boolean> =>
  new Promise((done) => {
    const look = (): void => {
      if (keeper.state !== "installing") done(keeper.state !== "redundant");
    };
    keeper.addEventListener("statechange", look);
    look();
  });

const rest = (ms: number): Promise<void> =>
  new Promise((done) => {
    const over = (): void => {
      clearTimeout(timer);
      removeEventListener("online", over);
      done();
    };
    const timer = setTimeout(over, ms);
    addEventListener("online", over);
  });
