// The keeper: the service worker that keeps the published game on the tablet and opens it from there. The build
// (vite.config.ts) writes it beside the page as keeper.js, with that version's page and the hash of each of its files
// inside, so each published version is a keeper of its own.
//
// A new keeper takes over only once every file of its version has arrived and been checked by its hash; until then the one
// before it goes on opening the game (contract_20403f6d31e6). From then on every opening gets the new page. A page names its
// files by names made from what is in them, so no opening mixes two versions; the copy before stays for a game still
// running on it, and goes at the next opening (contract_41dc5a170c9b).
//
// The host is shared with other pages: it answers only for the game's own page and files, and touches only copies named after its
// own folder (contract_dff011a29148). An address with a query is a check, and gets everything from the host
// (contract_b63bc79af159).
import { TAKE_OVER } from "./keep.ts";
import { createLoading } from "./loading.ts";

export interface Kept {
  /** The page, as published. */
  page: string;
  /** Every file the game asks for, by its address from the page, with its SHA-256 in hex. */
  files: Record<string, string>;
  /** Names the version: a hash of the rest. */
  version: string;
}
/** Written in by the build. */
declare const KEPT: Kept;

// What a service worker has that a page has not, as far as it is used here (TypeScript's own types for the two clash).
interface Lasting extends Event {
  waitUntil(work: Promise<unknown>): void;
}
interface Asked extends Lasting {
  readonly request: Request;
  readonly clientId: string;
  respondWith(answer: Promise<Response>): void;
}
interface Keeper {
  readonly registration: ServiceWorkerRegistration;
  readonly clients: { get(id: string): Promise<{ readonly url: string } | undefined> };
  skipWaiting(): Promise<void>;
  addEventListener(type: "install", heard: (event: Lasting) => void): void;
  addEventListener(type: "message", heard: (event: Lasting & { readonly data: unknown }) => void): void;
  addEventListener(type: "fetch", heard: (event: Asked) => void): void;
}
const keeper = globalThis as unknown as Keeper;

const scope = keeper.registration.scope;
const ours = `little-forest ${scope} `;
const name = ours + KEPT.version;
const addresses = Object.keys(KEPT.files).map((file) => new URL(file, scope).href);
// Where a copy says which copies it takes the place of.
const replaces = `${scope}replaces`;

const otherCopies = async (): Promise<string[]> => (await caches.keys()).filter((each) => each.startsWith(ours) && each !== name);

async function find(address: string): Promise<Response | undefined> {
  for (const each of [name, ...(await otherCopies())]) {
    const found = await (await caches.open(each)).match(address);
    if (found !== undefined) return found;
  }
  return undefined;
}

async function missing(): Promise<string[]> {
  const has = new Set((await (await caches.open(name)).keys()).map(({ url }) => url));
  return addresses.filter((address) => !has.has(address));
}

const hex = (bytes: ArrayBuffer): string => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

// Brings in what this version's copy lacks: from a copy already here where the file has not changed, else from the host, tried again
// till it is right. A file no longer there means a newer version is out: this one is given up.
async function fill(): Promise<void> {
  const copy = await caches.open(name);
  let giveUp!: (why: Error) => void;
  const gone = new Promise<never>((_, failed) => (giveUp = failed));
  const { load } = createLoading({ missing: () => giveUp(new Error("this version is no longer published")) });
  const bring = async (address: string): Promise<void> => {
    const wanted = KEPT.files[address.slice(scope.length)];
    const file = (await find(address)) ?? new Response(await load(address, async (bytes) => {
      if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== wanted) throw new Error("not the file published");
      return bytes;
    }));
    await copy.put(address, file);
  };
  await Promise.race([gone, Promise.all((await missing()).map(bring))]);
}

keeper.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      await fill();
      // Any other copy here is an older version's, whole or given up part-way.
      await (await caches.open(name)).put(replaces, Response.json(await otherCopies()));
      await keeper.skipWaiting();
    })(),
  ),
);

// The page asks this of a keeper that is whole and still waits (keep.ts).
keeper.addEventListener("message", (event) => {
  if (event.data === TAKE_OVER) event.waitUntil(keeper.skipWaiting());
});

async function removeOld(): Promise<void> {
  const copy = await caches.open(name);
  const old = (await (await copy.match(replaces))?.json()) as string[] | undefined;
  if (old === undefined) return;
  await Promise.all(old.map((each) => caches.delete(each)));
  await copy.delete(replaces);
}

async function open(event: Asked): Promise<Response> {
  // The browser may have thrown files away to make room: then the page comes from the host, and the copy is made whole again.
  if ((await missing()).length > 0) {
    event.waitUntil(fill().catch(() => {}));
    return fetch(event.request);
  }
  event.waitUntil(removeOld());
  return new Response(KEPT.page, { headers: { "content-type": "text/html; charset=utf-8" } });
}

async function answer({ request, clientId }: Asked): Promise<Response> {
  const asker = await keeper.clients.get(clientId);
  const check = asker !== undefined && new URL(asker.url).search !== "";
  return (check ? undefined : await find(request.url)) ?? fetch(request);
}

keeper.addEventListener("fetch", (event) => {
  const { url, mode, method } = event.request;
  const address = url.split("#")[0]!;
  if (method !== "GET") return;
  if (mode === "navigate") {
    if (address === scope || address === `${scope}index.html`) event.respondWith(open(event));
  } else if (address.startsWith(`${scope}assets/`)) event.respondWith(answer(event));
});
