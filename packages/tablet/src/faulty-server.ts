// A web server for a built game that goes wrong on purpose, as a patchy connection does: for the tests of the game's
// loading, and for seen-loading.ts. Never part of the game.
import { existsSync, readFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import path from "node:path";

/** What goes wrong with one answer: the connection drops before a word of it; a 503; half of it and then the connection
 * drops; half of it and then nothing more, the connection left open; not a word, the connection left open; a hotspot's own web
 * page in its place; or a 404. */
export type Fault = "refused" | "error" | "cut" | "stall" | "silent" | "portal" | "missing";

export interface FaultyServer {
  readonly url: string;
  /** Every file asked for, in order, by its name in the build, whatever folder it was asked from (index.html for the page). */
  readonly asked: string[];
  /** Drops every connection and answers no new one, till it is up again on the same address. */
  down(): Promise<void>;
  up(): Promise<void>;
  close(): Promise<void>;
}

const TYPES: Record<string, string> = { html: "text/html", js: "text/javascript", png: "image/png", webp: "image/webp", glb: "model/gltf-binary", mp3: "audio/mpeg" };

/** Serves the files of a folder. `fault` says what goes wrong with this file's nth answer (from 1), if anything; `slow` sends
 * everything over one narrow link, this many bytes a second in all, each answer this long in coming. */
export async function serveFaultily(folder: string | ((file: string) => Buffer | undefined), fault: (file: string, nth: number) => Fault | undefined = () => undefined, slow?: { bytesPerSecond: number; delay: number }): Promise<FaultyServer> {
  const read = typeof folder === "string" ? (file: string) => (existsSync(path.join(folder, file)) ? readFileSync(path.join(folder, file)) : undefined) : folder;
  const asked: string[] = [];
  const sockets = new Set<Socket>();
  // The narrow link: whose turn it is to send a piece, one piece at a time.
  let link = Promise.resolve();
  async function send(response: ServerResponse, body: Buffer): Promise<void> {
    if (slow === undefined) return void response.write(body);
    await wait(slow.delay);
    const piece = 8192;
    for (let at = 0; at < body.length && !response.destroyed; at += piece) {
      link = link.then(() => wait((1000 * piece) / slow.bytesPerSecond));
      await link;
      response.write(body.subarray(at, at + piece));
    }
  }
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url!, "http://game");
    const file = pathname.endsWith("/") ? "index.html" : path.basename(pathname);
    asked.push(file);
    const wrong = fault(file, asked.filter((name) => name === file).length);
    const body = read(file) ?? read(path.join("assets", file));
    if (wrong === "refused") return void response.destroy();
    if (wrong === "silent") return;
    if (wrong === "error") return void response.writeHead(503, { "content-type": "text/plain" }).end("no");
    if (wrong === "portal") return void response.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><p>Welcome to the hotspot");
    if (wrong === "missing" || body === undefined) return void response.writeHead(404, { "content-type": "text/plain" }).end("none");
    response.writeHead(200, { "content-type": TYPES[path.extname(file).slice(1)] ?? "application/octet-stream", "content-length": body.length, "cache-control": "max-age=600" });
    if (wrong === undefined) {
      await send(response, body);
      return void response.end();
    }
    await send(response, body.subarray(0, body.length >> 1));
    // Long enough for the half to be on its way.
    if (wrong === "cut") setTimeout(() => response.destroy(), 50);
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  const listen = (port: number): Promise<void> => new Promise((done, failed) => server.once("error", failed).listen(port, "127.0.0.1", done));
  const down = (): Promise<void> =>
    new Promise((done) => {
      server.close(() => done());
      for (const socket of sockets) socket.destroy();
    });
  await listen(0);
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/`, asked, down, up: () => listen(port), close: () => (server.listening ? down() : Promise.resolve()) };
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
