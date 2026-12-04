import { createHash, timingSafeEqual } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  originValidationResponse,
  localhostAllowedOrigins,
  type McpServerFactory,
} from "@modelcontextprotocol/server";
import { COMMAND_HELP } from "./cli";
import { expandHome } from "./config";
import { log } from "./log";

/** The streamable HTTP transport listens here only; TLS and a public address are for a reverse proxy. */
export const HTTP_HOST = "127.0.0.1";
export const DEFAULT_HTTP_PORT = 8765;
const MAX_BODY = 4 * 1024 * 1024;
const MIN_TOKEN_LENGTH = 16;

export class HttpSetupError extends Error {}

/** The HTTP server, and `stop`, which ends open streams so that closing does not wait for a client. */
export type HttpServer = Server & { stop(): Promise<void> };

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/** Equal-length hashes, so the comparison takes the same time for every wrong token. */
export function tokenMatches(header: string | undefined, token: string): boolean {
  const given = /^Bearer (\S+)$/i.exec(header ?? "")?.[1] ?? "";
  return timingSafeEqual(sha256(given), sha256(token));
}

/**
 * The bearer token: env GARMIN_MCP_HTTP_TOKEN, else the file of GARMIN_MCP_HTTP_TOKEN_FILE, which
 * other users must not be able to read (mode 0600; the check does not run on Windows). No token
 * is an error: the server never listens without one. Error messages never contain the token.
 */
export async function loadToken(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const file = env.GARMIN_MCP_HTTP_TOKEN_FILE?.trim();
  let token = env.GARMIN_MCP_HTTP_TOKEN?.trim() ?? "";
  if (!token && file) {
    const path = expandHome(file);
    try {
      if (process.platform !== "win32" && ((await stat(path)).mode & 0o077) !== 0) {
        throw new HttpSetupError(
          `The token file can be read by other users: ${path}. Run: chmod 600 ${path}`,
        );
      }
      token = (await readFile(path, "utf8")).trim();
    } catch (e) {
      if (e instanceof HttpSetupError) throw e;
      throw new HttpSetupError(
        `The token file cannot be read (${(e as NodeJS.ErrnoException).code ?? "unknown error"}): ${path}`,
      );
    }
  }
  if (!token) {
    throw new HttpSetupError(
      "No bearer token: set GARMIN_MCP_HTTP_TOKEN, or GARMIN_MCP_HTTP_TOKEN_FILE to a file with mode 0600",
    );
  }
  if (
    token.length < MIN_TOKEN_LENGTH ||
    /\s/.test(token) ||
    [...token].some((c) => c < " " || c === "\x7f")
  ) {
    throw new HttpSetupError(
      `The bearer token must have at least ${MIN_TOKEN_LENGTH} characters, without spaces or line breaks`,
    );
  }
  return token;
}

function parsePort(value: string | undefined): number {
  if (!value?.trim()) return DEFAULT_HTTP_PORT;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new HttpSetupError("GARMIN_MCP_HTTP_PORT must be a port number from 0 to 65535");
  }
  return port;
}

/** Resolves when `res` takes more data, or when the client has gone. */
function drained(res: ServerResponse): Promise<void> {
  return new Promise((done) => {
    const go = () => {
      res.off("drain", go).off("close", go);
      done();
    };
    res.on("drain", go).on("close", go);
  });
}

async function body(req: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) return undefined;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

/**
 * Starts the streamable HTTP transport on 127.0.0.1 at /mcp and resolves when it listens.
 * Every request needs `Authorization: Bearer <token>`; the Host and Origin headers must be
 * local, or a host of GARMIN_MCP_HTTP_ALLOWED_HOSTS (a comma list, for a reverse proxy).
 */
export async function serveHttp(
  factory: McpServerFactory,
  env: NodeJS.ProcessEnv = process.env,
): Promise<HttpServer> {
  const token = await loadToken(env);
  const port = parsePort(env.GARMIN_MCP_HTTP_PORT);
  const extra = (env.GARMIN_MCP_HTTP_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const hosts = [...localhostAllowedHostnames(), ...extra];
  const origins = [...localhostAllowedOrigins(), ...extra];
  const handler = createMcpHandler(factory, {
    // the message of an SDK error can come from a client; it never holds a secret of ours
    onerror: (e) => log("WARN", `HTTP transport: ${e.message}`),
  });

  const server = createHttpServer(async (req, res) => {
    try {
      let url: URL;
      try {
        url = new URL(req.url ?? "/", `http://${HTTP_HOST}`);
      } catch {
        // a target such as "//" is not a path
        res.writeHead(400).end();
        return;
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      }
      const probe = new Request(url, { method: "HEAD", headers });
      const rejected =
        hostHeaderValidationResponse(probe, hosts) ?? originValidationResponse(probe, origins);
      let response: Response;
      if (rejected) {
        response = rejected;
      } else if (!tokenMatches(req.headers.authorization, token)) {
        response = new Response("Unauthorized", {
          status: 401,
          headers: { "WWW-Authenticate": 'Bearer realm="garmin-personal"' },
        });
      } else if (url.pathname !== "/mcp") {
        response = new Response("Not found", { status: 404 });
      } else {
        const hasBody = req.method !== "GET" && req.method !== "HEAD";
        const data = hasBody ? await body(req) : undefined;
        if (hasBody && data === undefined) {
          response = new Response("Payload too large", { status: 413 });
        } else {
          const init: RequestInit = { method: req.method, headers };
          if (data) init.body = new Uint8Array(data);
          response = await handler.fetch(new Request(url, init));
        }
      }
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (!response.body) return void res.end();
      const reader = response.body.getReader();
      // a client that hangs up cancels the stream, and with it the tool call of its request
      res.on("close", () => void reader.cancel());
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        // a slow client: wait, so that the stream does not pile up in memory
        if (!res.write(value)) await drained(res);
      }
      res.end();
    } catch (e) {
      log("WARN", `HTTP transport: ${e instanceof Error ? e.message : "request failed"}`);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  server.on("close", () => void handler.close());
  let stopping: Promise<void> | undefined;
  // once: a second signal, or a second call, waits for the first stop
  const stop = () =>
    (stopping ??= (async () => {
      // first: a listen stream stays open until the handler closes it, and server.close waits for it
      await handler.close();
      const closed = new Promise<void>((done) => server.close(() => done()));
      server.closeAllConnections();
      await closed;
    })());

  await new Promise<void>((done, fail) => {
    server.once("error", (e: NodeJS.ErrnoException) => {
      const code = e.code ?? "unknown error";
      log("WARN", `HTTP transport did not start (${code}) on ${HTTP_HOST}:${port}`);
      fail(new HttpSetupError(`The HTTP server did not start (${code}) on ${HTTP_HOST}:${port}`));
    });
    server.listen(port, HTTP_HOST, done);
  });
  log(
    "INFO",
    `HTTP transport listening on ${HTTP_HOST}:${(server.address() as AddressInfo).port}/mcp`,
  );
  return Object.assign(server, { stop });
}

/**
 * `serve --http`: starts the transport and returns the exit code; it stays up until a signal.
 * `makeFactory` runs only after the arguments are checked, so the help and a wrong argument load no config.
 */
export async function serveCommand(
  args: string[],
  makeFactory: () => McpServerFactory,
  env: NodeJS.ProcessEnv = process.env,
): Promise<number> {
  try {
    if (args.includes("--help") || args.includes("-h")) {
      // not MCP: the help may go to stdout, as for the other commands
      process.stdout.write(`${COMMAND_HELP.serve}\n`);
      return 0;
    }
    if (args.length !== 1 || args[0] !== "--http") {
      throw new HttpSetupError("Usage: garmin-personal-mcp serve --http");
    }
    const server = await serveHttp(makeFactory(), env);
    for (const signal of ["SIGINT", "SIGTERM"] as const)
      process.once(signal, () => void server.stop());
    process.stderr.write(
      `Listening on ${HTTP_HOST}:${(server.address() as AddressInfo).port}/mcp\n`,
    );
    return 0;
  } catch (e) {
    const known = e instanceof HttpSetupError;
    process.stderr.write(`${known ? e.message : "The HTTP server did not start"}\n`);
    return 1;
  }
}
