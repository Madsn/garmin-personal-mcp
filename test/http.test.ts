import { chmodSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { Server } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadToken, serveCommand, serveHttp, tokenMatches, type HttpServer } from "../src/http";
import { log } from "../src/log";
import { WRITE_PROMPTS } from "../src/prompts";
import { createHttpFactory } from "../src/server";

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

let server: HttpServer | undefined;
let base = "";
const addr = () => server?.address() as AddressInfo;
const tokenFile = (mode: number, text = `${TOKEN}\n`) => {
  const file = join(mkdtempSync(join(tmpdir(), "http-")), "token");
  writeFileSync(file, text);
  chmodSync(file, mode);
  return file;
};

async function start(
  env: NodeJS.ProcessEnv = { GARMIN_MCP_HTTP_TOKEN: TOKEN },
  make: typeof factory = factory,
) {
  server = await serveHttp(make, { GARMIN_MCP_HTTP_PORT: "0", ...env });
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

  it("answers 400 for a request target that is not a path", async () => {
    await start();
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
    expect(status).toBe(400);
  });

  it("logs a request whose body breaks off, and keeps serving", async () => {
    await start();
    const socket = connect(addr().port, "127.0.0.1");
    await new Promise<void>((done) => socket.once("connect", () => done()));
    socket.write(
      `POST /mcp HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer ${TOKEN}\r\nContent-Length: 100\r\n\r\n{`,
    );
    socket.destroy();
    await vi.waitFor(() =>
      expect(vi.mocked(log)).toHaveBeenCalledWith(
        "WARN",
        expect.stringContaining("HTTP transport"),
      ),
    );
    expect((await post({ authorization: `Bearer ${TOKEN}` })).status).toBe(200);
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
    expect(await statusOf("evil.example")).toBe(403);
    expect(await statusOf("mcp.example")).not.toBe(403);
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
    await expect(serveHttp(factory, { GARMIN_MCP_HTTP_TOKEN: TOKEN })).rejects.toThrow(
      "did not start (unknown error)",
    );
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
    const make = vi.fn(() => factory);
    expect(await serveCommand([], make, {})).toBe(1);
    expect(await serveCommand(["--http", "--port"], make, {})).toBe(1);
    expect(make).not.toHaveBeenCalled();
    expect(await serveCommand(["--http"], () => factory, {})).toBe(1);
    expect(await serveCommand(["--http"], () => factory, { GARMIN_MCP_HTTP_PORT: "x" })).toBe(1);
    const text = err.mock.calls.map((c) => String(c[0])).join("");
    expect(text).toContain("Usage: garmin-personal-mcp serve --http");
    expect(text).toContain("No bearer token");
  });

  it("says that the port is in use, with the error code, and keeps stdout free", async () => {
    const err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const out = vi.spyOn(process.stdout, "write");
    await start();
    const env = {
      GARMIN_MCP_HTTP_TOKEN: TOKEN,
      GARMIN_MCP_HTTP_PORT: String(addr().port),
    };
    expect(await serveCommand(["--http"], () => factory, env)).toBe(1);
    expect(String(err.mock.calls[0]?.[0])).toBe(
      `The HTTP server did not start (EADDRINUSE) on 127.0.0.1:${addr().port}\n`,
    );
    expect(vi.mocked(log)).toHaveBeenCalledWith("WARN", expect.stringContaining("EADDRINUSE"));
    expect(JSON.stringify(vi.mocked(log).mock.calls)).not.toContain(TOKEN);
    expect(out).not.toHaveBeenCalled();
  });

  it("starts, says where it listens and closes on a signal", async () => {
    const err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const once = vi.spyOn(process, "once").mockReturnValue(process);
    const env = { GARMIN_MCP_HTTP_TOKEN: TOKEN, GARMIN_MCP_HTTP_PORT: "0" };
    expect(await serveCommand(["--http"], () => factory, env)).toBe(0);
    expect(String(err.mock.calls[0]?.[0])).toMatch(/^Listening on 127\.0\.0\.1:\d+\/mcp/);
    expect(String(err.mock.calls[0]?.[0])).not.toContain(TOKEN);
    const handlers = once.mock.calls.map((c) => c[1] as () => void);
    expect(handlers).toHaveLength(2);
    for (const h of handlers) h();
  });
});

describe("serveCommand help", () => {
  it.each(["--help", "-h"])("prints the help and exits 0 for serve %s", async (flag) => {
    const out = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const make = vi.fn(() => factory);
    expect(await serveCommand([flag], make, {})).toBe(0);
    expect(make).not.toHaveBeenCalled();
    expect(String(out.mock.calls[0]?.[0])).toMatch(/^Usage: garmin-personal-mcp serve --http/);
  });
});

const auth = { authorization: `Bearer ${TOKEN}` };
const headers = {
  ...auth,
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
};
/** The status of an initialize request with this Host header (fetch cannot set it). */
const statusOf = (host: string) =>
  new Promise<number>((done) => {
    const req = request(base, { method: "POST", headers: { ...headers, host } }, (res) => {
      res.resume();
      done(res.statusCode ?? 0);
    });
    req.end(JSON.stringify(initialize));
  });
const rpc = async (method: string, params: object = {}, id = 1) =>
  (
    await fetch(base, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    })
  ).text();

/** A fake Garmin: it counts the token requests, and answers every other request with {}. */
function fakeGarmin() {
  const real = fetch;
  const garmin: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).startsWith("http://127.0.0.1")) return real(url, init);
      garmin.push(String(url));
      const body = String(url).includes("personal-api-key/token")
        ? '{"access_token":"a","expires_in":3600}'
        : "{}";
      return new Response(body, { headers: { "content-type": "application/json" } });
    }),
  );
  vi.stubEnv("GARMIN_PERSONAL_API_KEY", "dummy-key");
  return garmin;
}
const config = () => ({
  baseUrl: "https://api.test",
  apiKeyFile: "/none",
  dataDir: mkdtempSync(join(tmpdir(), "http-data-")),
});
const toolNames = async () => {
  const text = await rpc("tools/list");
  const data = /data: (.*)/.exec(text)?.[1] ?? text;
  return (JSON.parse(data).result.tools as { name: string }[]).map((t) => t.name);
};

describe("shared parts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("asks Garmin for one token in three tool calls", async () => {
    const garmin = fakeGarmin();
    await start({ GARMIN_MCP_HTTP_TOKEN: TOKEN }, createHttpFactory(config(), {}));
    for (let i = 0; i < 3; i++) {
      expect(await rpc("tools/call", { name: "getHeartRateZones", arguments: {} })).toContain(
        "result",
      );
    }
    expect(garmin.filter((u) => u.includes("personal-api-key/token"))).toHaveLength(1);
    expect(garmin.filter((u) => u.includes("heartRateZones"))).toHaveLength(3);
  });
});

describe("write tools", () => {
  const WRITE = ["writeDashboard", "editDashboard", "scheduleDashboardRefresh"];
  afterEach(() => vi.unstubAllGlobals());

  it("leaves them out of tools/list by default and keeps the read tools", async () => {
    await start({ GARMIN_MCP_HTTP_TOKEN: TOKEN }, createHttpFactory(config(), {}));
    const names = await toolNames();
    for (const name of WRITE) expect(names).not.toContain(name);
    expect(names).toEqual(
      expect.arrayContaining(["getHeartRateZones", "showDashboard", "getYearReview"]),
    );
    // another value than 1 is not an opt-in
    await server?.stop();
    await start(
      { GARMIN_MCP_HTTP_TOKEN: TOKEN },
      createHttpFactory(config(), { GARMIN_MCP_HTTP_ALLOW_WRITE_TOOLS: "true" }),
    );
    expect(await toolNames()).not.toContain("writeDashboard");
  });

  it("offers them with GARMIN_MCP_HTTP_ALLOW_WRITE_TOOLS=1", async () => {
    await start(
      { GARMIN_MCP_HTTP_TOKEN: TOKEN },
      createHttpFactory(config(), { GARMIN_MCP_HTTP_ALLOW_WRITE_TOOLS: "1" }),
    );
    expect(await toolNames()).toEqual(expect.arrayContaining(WRITE));
  });
});

const listOf = async (method: string, key: string) => {
  const text = await rpc(method);
  const data = /data: (.*)/.exec(text)?.[1] ?? text;
  return (JSON.parse(data).result[key] as { name: string }[]).map((t) => t.name);
};

describe("write prompts", () => {
  it("leaves out the prompts of the write tools by default, and offers them with the opt-in", async () => {
    await start({ GARMIN_MCP_HTTP_TOKEN: TOKEN }, createHttpFactory(config(), {}));
    const names = await listOf("prompts/list", "prompts");
    for (const name of WRITE_PROMPTS) expect(names).not.toContain(name);
    expect(names).toEqual(expect.arrayContaining(["run-review", "year-review"]));
    await server?.stop();
    await start(
      { GARMIN_MCP_HTTP_TOKEN: TOKEN },
      createHttpFactory(config(), { GARMIN_MCP_HTTP_ALLOW_WRITE_TOOLS: "1" }),
    );
    expect(await listOf("prompts/list", "prompts")).toEqual(
      expect.arrayContaining([...WRITE_PROMPTS]),
    );
  });

  it("lists every prompt file that names a write tool", () => {
    const named = readdirSync(new URL("../prompts/", import.meta.url))
      .filter((f) => f.endsWith(".md"))
      .filter((f) =>
        /writeDashboard|editDashboard|scheduleDashboardRefresh/.test(
          readFileSync(new URL(`../prompts/${f}`, import.meta.url), "utf8"),
        ),
      )
      // the freeform text is a layout of training-dashboard
      .map((f) => f.replace(/\.md$/, "").replace(/-freeform$/, ""));
    expect(new Set(named)).toEqual(WRITE_PROMPTS);
  });
});

describe("page paths", () => {
  it("refuses a page outside the data dir for showDashboard and getYearReview", async () => {
    await start({ GARMIN_MCP_HTTP_TOKEN: TOKEN }, createHttpFactory(config(), {}));
    for (const name of ["showDashboard", "getYearReview"]) {
      const text = await rpc("tools/call", { name, arguments: { path: "/etc/page.html" } });
      expect(text).toContain("Over HTTP, the page must be in the data dir");
    }
  });
});

describe("close", () => {
  it("ends while a client holds a subscriptions/listen stream open", async () => {
    await start({ GARMIN_MCP_HTTP_TOKEN: TOKEN }, () => {
      const m = new McpServer({ name: "garmin-personal", version: "0.0.0" });
      m.registerTool("t", { description: "d" }, async () => ({ content: [] }));
      return m;
    });
    const listen = {
      jsonrpc: "2.0",
      id: 7,
      method: "subscriptions/listen",
      params: {
        notifications: { toolsListChanged: true },
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "t", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    };
    const open = request(base, {
      method: "POST",
      headers: {
        ...headers,
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": "subscriptions/listen",
      },
    });
    open.on("error", () => undefined);
    await new Promise<void>((done) => {
      open.on("response", (res) => {
        res.on("error", () => undefined);
        res.once("data", () => done());
      });
      open.end(JSON.stringify(listen));
    });
    // a bounded real wait: before the fix, the close stays pending as long as the stream is open
    const result = await Promise.race([
      server!.stop().then(() => "closed"),
      new Promise((done) => setTimeout(() => done("pending"), 3000)),
    ]);
    expect(result).toBe("closed");
  });
});

describe("request details", () => {
  it("lowercases and trims the hosts of the allowed list", async () => {
    await start({
      GARMIN_MCP_HTTP_TOKEN: TOKEN,
      GARMIN_MCP_HTTP_ALLOWED_HOSTS: " MCP.Example , Other.Example",
    });
    expect(await statusOf("mcp.example")).toBe(200);
    expect(await statusOf("other.example")).toBe(200);
    expect(await statusOf("evil.example")).toBe(403);
  });

  it("waits for the client to drain and sends a large answer whole", async () => {
    const big = "x".repeat(8 * 1024 * 1024);
    await start({ GARMIN_MCP_HTTP_TOKEN: TOKEN }, () => {
      const m = new McpServer({ name: "garmin-personal", version: "0.0.0" });
      m.registerTool("big", { description: "d", inputSchema: z.object({}) }, async () => ({
        content: [{ type: "text" as const, text: big }],
      }));
      return m;
    });
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "big", arguments: {} },
    });
    const size = await new Promise<number>((done, fail) => {
      const req = request(base, { method: "POST", headers }, (res) => {
        // 8 MiB is far over the socket's buffer: the server's writes wait for drain
        let n = 0;
        res.on("data", (c: Buffer) => (n += c.length));
        res.on("end", () => done(n));
      });
      req.on("error", fail);
      req.end(body);
    });
    expect(size).toBeGreaterThan(big.length);
  });

  it("aborts the signal of a tool call when the client hangs up", async () => {
    let signal: AbortSignal | undefined;
    let started!: () => void;
    const running = new Promise<void>((done) => (started = done));
    await start({ GARMIN_MCP_HTTP_TOKEN: TOKEN }, () => {
      const m = new McpServer({ name: "garmin-personal", version: "0.0.0" });
      m.registerTool("slow", { description: "d", inputSchema: z.object({}) }, async (_a, ctx) => {
        signal = ctx.mcpReq.signal;
        started();
        await new Promise((done) => signal?.addEventListener("abort", done, { once: true }));
        return { content: [] };
      });
      return m;
    });
    const controller = new AbortController();
    fetch(base, {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "slow", arguments: {} },
      }),
      signal: controller.signal,
    }).catch(() => undefined);
    await running;
    expect(signal?.aborted).toBe(false);
    controller.abort();
    await vi.waitFor(() => expect(signal?.aborted).toBe(true));
  });
});
