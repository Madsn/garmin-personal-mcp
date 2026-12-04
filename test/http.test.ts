import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadToken, serveCommand, serveHttp, tokenMatches } from "../src/http";
import { log } from "../src/log";

vi.mock("../src/log", () => ({ log: vi.fn() }));

const TOKEN = "test-token-0123456789";
const factory = () => new McpServer({ name: "garmin-personal", version: "0.0.0" });
const initialize = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "t", version: "1" },
  },
};

let server: Server | undefined;
let base = "";
const addr = () => server?.address() as AddressInfo;
const tokenFile = (mode: number, text = `${TOKEN}\n`) => {
  const file = join(mkdtempSync(join(tmpdir(), "http-")), "token");
  writeFileSync(file, text);
  chmodSync(file, mode);
  return file;
};

async function start(env: NodeJS.ProcessEnv = { GARMIN_MCP_HTTP_TOKEN: TOKEN }) {
  server = await serveHttp(factory, { GARMIN_MCP_HTTP_PORT: "0", ...env });
  base = `http://127.0.0.1:${addr().port}/mcp`;
}

const post = (headers: Record<string, string> = {}, url = base) =>
  fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify(initialize),
  });

beforeEach(() => vi.mocked(log).mockClear());
afterEach(async () => {
  vi.restoreAllMocks();
  await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
  server = undefined;
});

describe("serveHttp", () => {
  it("answers 401 without a token and with a wrong one", async () => {
    await start();
    for (const headers of [
      {} as Record<string, string>,
      { authorization: "Bearer wrong" },
      { authorization: TOKEN },
    ]) {
      const r = await post(headers);
      expect(r.status).toBe(401);
      expect(r.headers.get("www-authenticate")).toContain("Bearer");
    }
    expect((await fetch(base)).status).toBe(401);
  });

  it("answers an initialize request with the right token", async () => {
    await start();
    const r = await post({ authorization: `Bearer ${TOKEN}` });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('"name":"garmin-personal"');
  });

  it("answers a notification with 202 and no body", async () => {
    await start();
    const r = await fetch(base, {
      method: "POST",
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
    expect(r.status).toBe(202);
    expect(await r.text()).toBe("");
  });

  it("answers 404 for another path and 405 for a GET, after the token check", async () => {
    await start();
    const auth = { authorization: `Bearer ${TOKEN}` };
    expect((await post(auth, base.replace("/mcp", "/other"))).status).toBe(404);
    expect((await fetch(base, { headers: auth })).status).toBe(405);
  });

  it("answers 500 and logs when the request cannot be read", async () => {
    await start();
    const { request } = await import("node:http");
    const status = await new Promise<number>((done) => {
      request(
        base.replace("/mcp", "//"),
        { headers: { authorization: `Bearer ${TOKEN}` } },
        (res) => {
          res.resume();
          done(res.statusCode ?? 0);
        },
      ).end();
    });
    expect(status).toBe(500);
    expect(vi.mocked(log)).toHaveBeenCalledWith("WARN", expect.stringContaining("HTTP transport"));
  });

  it("answers 413 for a body over 4 MiB", async () => {
    await start();
    const r = await fetch(base, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: "x".repeat(4 * 1024 * 1024 + 1),
    });
    expect(r.status).toBe(413);
  });

  it("refuses a foreign Host or Origin, and allows a Host of the allowed list", async () => {
    await start({ GARMIN_MCP_HTTP_TOKEN: TOKEN, GARMIN_MCP_HTTP_ALLOWED_HOSTS: "mcp.example" });
    const auth = { authorization: `Bearer ${TOKEN}` };
    expect((await post({ ...auth, origin: "http://evil.example" })).status).toBe(403);
    // fetch cannot set Host; the raw request can
    const { request } = await import("node:http");
    const status = (host: string) =>
      new Promise<number>((done) => {
        const req = request(base, { method: "POST", headers: { ...auth, host } }, (res) => {
          res.resume();
          done(res.statusCode ?? 0);
        });
        req.end(JSON.stringify(initialize));
      });
    expect(await status("evil.example")).toBe(403);
    expect(await status("mcp.example")).not.toBe(403);
  });

  it("listens on 127.0.0.1 only and never logs the token", async () => {
    await start();
    expect(addr().address).toBe("127.0.0.1");
    await post({ authorization: "Bearer wrong-token-0123456789" });
    await post({ authorization: `Bearer ${TOKEN}` });
    expect(vi.mocked(log).mock.calls.length).toBeGreaterThan(0);
    expect(JSON.stringify(vi.mocked(log).mock.calls)).not.toContain(TOKEN);
  });

  it("answers 500 and logs when the server factory fails", async () => {
    server = await serveHttp(
      () => {
        throw new Error("boom");
      },
      { GARMIN_MCP_HTTP_PORT: "0", GARMIN_MCP_HTTP_TOKEN: TOKEN },
    );
    const url = `http://127.0.0.1:${addr().port}/mcp`;
    const r = await post({ authorization: `Bearer ${TOKEN}` }, url);
    expect(r.status).toBeGreaterThanOrEqual(500);
  });

  it("refuses a port that is not a number", async () => {
    await expect(
      serveHttp(factory, { GARMIN_MCP_HTTP_TOKEN: TOKEN, GARMIN_MCP_HTTP_PORT: "http" }),
    ).rejects.toThrow("GARMIN_MCP_HTTP_PORT");
  });

  it("uses the default port when none is set", async () => {
    // the port can be taken: the point is that it is not 0
    const listen = vi.spyOn((await import("node:http")).Server.prototype, "listen");
    listen.mockImplementation(function (this: Server, ...a: unknown[]) {
      queueMicrotask(() => this.emit("error", new Error("in use")));
      void a;
      return this;
    });
    await expect(serveHttp(factory, { GARMIN_MCP_HTTP_TOKEN: TOKEN })).rejects.toThrow("in use");
    expect(listen.mock.calls[0]?.[0]).toBe(8765);
  });
});

describe("loadToken", () => {
  it("refuses to start without a token", async () => {
    await expect(loadToken({})).rejects.toThrow("No bearer token");
    await expect(serveHttp(factory, { GARMIN_MCP_HTTP_TOKEN: "  " })).rejects.toThrow(
      "No bearer token",
    );
  });

  it("reads the token from a file with mode 0600", async () => {
    expect(await loadToken({ GARMIN_MCP_HTTP_TOKEN_FILE: tokenFile(0o600) })).toBe(TOKEN);
    await start({ GARMIN_MCP_HTTP_TOKEN_FILE: tokenFile(0o600) });
    expect((await post({ authorization: `Bearer ${TOKEN}` })).status).toBe(200);
  });

  it("gives the variable priority over the file", async () => {
    const env = {
      GARMIN_MCP_HTTP_TOKEN: "other-token-0123456789",
      GARMIN_MCP_HTTP_TOKEN_FILE: "/none",
    };
    expect(await loadToken(env)).toBe("other-token-0123456789");
  });

  it("rejects a file that other users can read, without the token in the error", async () => {
    const file = tokenFile(0o640);
    const error = await loadToken({ GARMIN_MCP_HTTP_TOKEN_FILE: file }).catch((e: Error) => e);
    expect((error as Error).message).toContain("chmod 600");
    expect((error as Error).message).not.toContain(TOKEN);
  });

  it("rejects a missing file and a bad token", async () => {
    await expect(loadToken({ GARMIN_MCP_HTTP_TOKEN_FILE: "/none/token" })).rejects.toThrow(
      "ENOENT",
    );
    await expect(loadToken({ GARMIN_MCP_HTTP_TOKEN: "short" })).rejects.toThrow("at least 16");
    await expect(loadToken({ GARMIN_MCP_HTTP_TOKEN: `${TOKEN} two` })).rejects.toThrow(
      "at least 16",
    );
    const file = tokenFile(0o600, "\n");
    await expect(loadToken({ GARMIN_MCP_HTTP_TOKEN_FILE: file })).rejects.toThrow("No bearer");
  });
});

describe("tokenMatches", () => {
  it("accepts only the exact token in a Bearer header", () => {
    expect(tokenMatches(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(tokenMatches(`bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(tokenMatches(`Bearer ${TOKEN}x`, TOKEN)).toBe(false);
    expect(tokenMatches(TOKEN, TOKEN)).toBe(false);
    expect(tokenMatches(undefined, TOKEN)).toBe(false);
  });
});

describe("serveCommand", () => {
  it("fails with a message and code 1 without --http or without a token", async () => {
    const err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await serveCommand([], factory, {})).toBe(1);
    expect(await serveCommand(["--http"], factory, {})).toBe(1);
    expect(await serveCommand(["--http"], factory, { GARMIN_MCP_HTTP_PORT: "x" })).toBe(1);
    const text = err.mock.calls.map((c) => String(c[0])).join("");
    expect(text).toContain("Usage: garmin-personal-mcp serve --http");
    expect(text).toContain("No bearer token");
  });

  it("hides an unexpected error and keeps stdout free", async () => {
    const err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const out = vi.spyOn(process.stdout, "write");
    await start();
    const env = {
      GARMIN_MCP_HTTP_TOKEN: TOKEN,
      GARMIN_MCP_HTTP_PORT: String(addr().port),
    };
    expect(await serveCommand(["--http"], factory, env)).toBe(1);
    expect(String(err.mock.calls[0]?.[0])).toBe("The HTTP server did not start\n");
    expect(out).not.toHaveBeenCalled();
  });

  it("starts, says where it listens and closes on a signal", async () => {
    const err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const once = vi.spyOn(process, "once").mockReturnValue(process);
    const env = { GARMIN_MCP_HTTP_TOKEN: TOKEN, GARMIN_MCP_HTTP_PORT: "0" };
    expect(await serveCommand(["--http"], factory, env)).toBe(0);
    expect(String(err.mock.calls[0]?.[0])).toMatch(/^Listening on 127\.0\.0\.1:\d+\/mcp/);
    expect(String(err.mock.calls[0]?.[0])).not.toContain(TOKEN);
    const handlers = once.mock.calls.map((c) => c[1] as () => void);
    expect(handlers).toHaveLength(2);
    for (const h of handlers) h();
  });
});
