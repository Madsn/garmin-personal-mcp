import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expandHome, loadConfig } from "../src/config";

describe("loadConfig", () => {
  it("defaults to ~/.config/garmin-mcp/api-key and ~/workspace/garmin-data", () => {
    expect(loadConfig({})).toEqual({
      baseUrl: "https://personal.connectapi.garmin.com",
      apiKeyFile: join(homedir(), ".config/garmin-mcp/api-key"),
      dataDir: join(homedir(), "workspace/garmin-data"),
    });
  });

  it("reads the env vars", () => {
    expect(
      loadConfig({
        GARMIN_BASE_URL: "https://example.test",
        GARMIN_API_KEY_FILE: "/k",
        GARMIN_DATA_DIR: "/d",
      }),
    ).toEqual({
      baseUrl: "https://example.test",
      apiKeyFile: resolve("/k"),
      dataDir: resolve("/d"),
    });
  });

  it("ignores empty env vars", () => {
    expect(loadConfig({ GARMIN_DATA_DIR: "" }).dataDir).toBe(
      join(homedir(), "workspace/garmin-data"),
    );
    expect(loadConfig({ GARMIN_API_KEY_FILE: "" }).apiKeyFile).toBe(
      join(homedir(), ".config/garmin-mcp/api-key"),
    );
  });

  it.each([
    ["~", () => resolve(homedir())],
    ["~/x", () => resolve(homedir(), "x")],
    ["~\\x", () => resolve(`${homedir()}\\x`)],
    ["~x/y", () => resolve("~x/y")],
    ["rel/dir", () => resolve("rel/dir")],
    ["/d", () => resolve("/d")],
  ])("makes %s an absolute path for both folders", (value, expected) => {
    const config = loadConfig({ GARMIN_DATA_DIR: value, GARMIN_API_KEY_FILE: value });
    expect(config.dataDir).toBe(expected());
    expect(config.apiKeyFile).toBe(expected());
  });

  it("expands each variable on its own", () => {
    const config = loadConfig({ GARMIN_DATA_DIR: "~/d" });
    expect(config.dataDir).toBe(resolve(homedir(), "d"));
    expect(config.apiKeyFile).toBe(join(homedir(), ".config/garmin-mcp/api-key"));
    expect(loadConfig({ GARMIN_API_KEY_FILE: "~/k" }).apiKeyFile).toBe(resolve(homedir(), "k"));
  });
});

describe("expandHome", () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock("node:os");
  });

  it("keeps $& and other replacement patterns of the home folder literal", async () => {
    vi.resetModules();
    vi.doMock("node:os", async (original) => ({
      ...(await original<typeof import("node:os")>()),
      homedir: () => "/home/$&x",
    }));
    const config = await import("../src/config");
    expect(config.expandHome("~/y")).toBe("/home/$&x/y");
    expect(config.expandHome("~")).toBe("/home/$&x");
  });

  it("leaves ~user, a ~ inside the text and a plain path alone", () => {
    expect(expandHome("~user/y")).toBe("~user/y");
    expect(expandHome("/a/~/b")).toBe("/a/~/b");
    expect(expandHome("rel")).toBe("rel");
  });
});
